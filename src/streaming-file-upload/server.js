import fs from 'node:fs'
import path from 'node:path'
import { once } from 'node:events'
import { finished } from 'node:stream/promises'

import * as grpc from '@grpc/grpc-js'
import * as protoLoader from '@grpc/proto-loader'

// Resolve the Protobuf Definition (relative to this file, so the lab can be started from any directory)
const SERVICE_PROTO = path.join(import.meta.dirname, 'sample.proto')

// Uploaded files are saved here
const UPLOADS_DIR = path.join(import.meta.dirname, 'files', 'uploads')

const packageDefinition = protoLoader.loadSync(SERVICE_PROTO, {
  enums: String,
  keepCase: true,
  oneofs: true
})

const serviceProto = grpc.loadPackageDefinition(packageDefinition)

// Service Implementation

// An Error carrying the gRPC status code to send back to the client
const grpcError = (code, message) => Object.assign(new Error(message), { code })

const upload = async (call, callback) => {
  let file
  let filePath

  try {
    // A client stream is an async iterable, so the messages can be consumed with for await...of
    for await (const fileStream of call) {
      // With `oneofs: true`, the `request` property names the field of the oneof that is set
      switch (fileStream.request) {
        case 'metadata': {
          const { fileName } = fileStream.metadata

          // Only accept a plain file name, so a client can't write outside of the uploads directory
          if (!fileName || fileName !== path.basename(fileName)) throw grpcError(grpc.status.INVALID_ARGUMENT, 'Invalid file name.')

          await fs.promises.mkdir(UPLOADS_DIR, { recursive: true })

          // Write to a temporary file first, so a failed upload never leaves a partial file under the final name
          filePath = path.join(UPLOADS_DIR, fileName)
          file = fs.createWriteStream(`${filePath}.part`)
          break
        }
        case 'file':
          if (!file) throw grpcError(grpc.status.INVALID_ARGUMENT, 'The file metadata must be sent before the file contents.')

          // Respect the file's backpressure: wait until it has flushed before writing more
          if (!file.write(fileStream.file.chunk)) await once(file, 'drain')
          break
      }
    }

    // The stream also ends when the client cancels the call, in which case the upload is incomplete
    if (call.cancelled) throw grpcError(grpc.status.CANCELLED, 'The upload was cancelled by the client.')

    if (!file) throw grpcError(grpc.status.INVALID_ARGUMENT, 'No file was uploaded.')

    // Wait until everything has been written to disk, then move the file into place before replying
    file.end()
    await finished(file)
    await fs.promises.rename(file.path, filePath)

    console.info(`File uploaded to ${filePath}`)

    callback(null, {
      status: 'SUCCESS'
    })
  } catch (err) {
    if (file) {
      file.destroy()
      await fs.promises.rm(file.path, { force: true })
    }

    console.error('Upload failed:', err.message)

    // Errors without a gRPC status code (e.g. disk errors) are reported as INTERNAL
    callback({ code: typeof err.code === 'number' ? err.code : grpc.status.INTERNAL, details: err.message })
  }
}

// Server Setup
const server = new grpc.Server()

// Add Service Implementation to Server
server.addService(serviceProto.file.FileUploadService.service, { upload })

// Start the gRPC Server (since @grpc/grpc-js 1.10, bindAsync starts the server; calling server.start() is no longer needed)
server.bindAsync('0.0.0.0:50051', grpc.ServerCredentials.createInsecure(), (err, port) => {
  if (err) return console.error(err)

  console.info(`gRPC Server is now listening on port ${port}`)
})
