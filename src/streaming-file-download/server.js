import fs from 'node:fs'
import path from 'node:path'
import { pipeline } from 'node:stream/promises'

import * as grpc from '@grpc/grpc-js'
import * as protoLoader from '@grpc/proto-loader'

// Resolve the Protobuf Definition (relative to this file, so the lab can be started from any directory)
const SERVICE_PROTO = path.join(import.meta.dirname, 'sample.proto')

// Files that can be downloaded are served from here
const FILES_DIR = path.join(import.meta.dirname, 'files')

const packageDefinition = protoLoader.loadSync(SERVICE_PROTO, {
  keepCase: true
})

const serviceProto = grpc.loadPackageDefinition(packageDefinition)

// Service Implementation
const download = async (call) => {
  const { fileName } = call.request

  // Only accept a plain file name, so a client can't read files outside of the files directory
  if (!fileName || fileName !== path.basename(fileName)) {
    // Errors are sent to the client by emitting them on the call
    return call.emit('error', { code: grpc.status.INVALID_ARGUMENT, details: 'Invalid file name.' })
  }

  const filePath = path.join(FILES_DIR, fileName)

  try {
    await fs.promises.access(filePath, fs.constants.R_OK)
  } catch (err) {
    if (err.code === 'ENOENT') return call.emit('error', { code: grpc.status.NOT_FOUND, details: `File "${fileName}" not found.` })

    console.error('Download failed:', err.message)
    return call.emit('error', { code: grpc.status.INTERNAL, details: 'Failed to read the file.' })
  }

  try {
    // Send contents from the file on a per chunk basis. pipeline() takes care of backpressure
    // (it waits while the client is slower than the disk) and ends the call once the whole file has been sent.
    await pipeline(
      fs.createReadStream(filePath),
      async function* (chunks) {
        for await (const chunk of chunks) yield { chunk }
      },
      call
    )
  } catch (err) {
    if (call.cancelled) return console.info('Download cancelled by the client.')

    console.error('Download failed:', err.message)
    call.emit('error', { code: grpc.status.INTERNAL, details: 'Failed to read the file.' })
  }
}

// Server Setup
const server = new grpc.Server()

// Add Service Implementation to Server
server.addService(serviceProto.file.FileDownloadService.service, { download })

// Start the gRPC Server (since @grpc/grpc-js 1.10, bindAsync starts the server; calling server.start() is no longer needed)
server.bindAsync('0.0.0.0:50051', grpc.ServerCredentials.createInsecure(), (err, port) => {
  if (err) return console.error(err)

  console.info(`gRPC Server is now listening on port ${port}`)
})
