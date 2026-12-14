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
const upload = async (call, callback) => {
  let file

  try {
    // A client stream is an async iterable, so the messages can be consumed with for await...of
    for await (const fileStream of call) {
      // With `oneofs: true`, the `request` property names the field of the oneof that is set
      switch (fileStream.request) {
        case 'metadata': {
          // Only keep the base name, so a client can't write outside of the uploads directory
          const fileName = path.basename(fileStream.metadata.fileName)

          await fs.promises.mkdir(UPLOADS_DIR, { recursive: true })
          file = fs.createWriteStream(path.join(UPLOADS_DIR, fileName))
          break
        }
        case 'file':
          if (!file)
            throw Object.assign(new Error('The file metadata must be sent before the file contents.'), {
              grpcCode: grpc.status.INVALID_ARGUMENT
            })

          // Respect the file's backpressure: wait until it has flushed before writing more
          if (!file.write(fileStream.file.chunk)) await once(file, 'drain')
          break
      }
    }

    if (!file) throw Object.assign(new Error('No file was uploaded.'), { grpcCode: grpc.status.INVALID_ARGUMENT })

    // Wait until everything has been written to disk before replying
    file.end()
    await finished(file)

    console.info(`File uploaded to ${file.path}`)

    callback(null, {
      status: 'SUCCESS'
    })
  } catch (err) {
    file?.destroy()
    console.error('Upload failed:', err.message)

    callback({ code: err.grpcCode ?? grpc.status.INTERNAL, details: err.message })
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
