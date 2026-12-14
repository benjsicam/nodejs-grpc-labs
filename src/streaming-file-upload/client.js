import fs from 'node:fs'
import path from 'node:path'
import { pipeline } from 'node:stream/promises'

import * as grpc from '@grpc/grpc-js'
import * as protoLoader from '@grpc/proto-loader'

// Resolve the Protobuf Definition (relative to this file, so the lab can be started from any directory)
const SERVICE_PROTO = path.join(import.meta.dirname, 'sample.proto')

const packageDefinition = protoLoader.loadSync(SERVICE_PROTO, {
  enums: String,
  keepCase: true,
  oneofs: true
})

const serviceProto = grpc.loadPackageDefinition(packageDefinition)

// Initialize the gRPC client
const client = new serviceProto.file.FileUploadService('localhost:50051', grpc.credentials.createInsecure())

// Invoke the Service operation/function and get a Writable stream back
const call = client.upload((err, response) => {
  client.close()

  if (err) {
    process.exitCode = 1
    return console.error('Upload failed:', err.details)
  }

  console.log('Upload Status:', response.status)
})

// Send the file metadata first
call.write({
  metadata: {
    fileName: 'landscape.jpeg'
  }
})

// Then stream the file, one chunk per message. pipeline() takes care of backpressure
// (it waits whenever the gRPC stream's buffer is full) and ends the call once the whole file has been sent.
try {
  await pipeline(
    fs.createReadStream(path.join(import.meta.dirname, 'files', 'image.jpeg')),
    async function* (chunks) {
      for await (const chunk of chunks) yield { file: { chunk } }
    },
    call
  )
} catch (err) {
  // gRPC errors (they carry call metadata) are already reported by the upload callback above.
  // Anything else, such as the local file not being readable, is reported here.
  if (!(err.metadata instanceof grpc.Metadata)) {
    process.exitCode = 1
    console.error(err)
  }
}
