import fs from 'node:fs'
import path from 'node:path'
import { pipeline } from 'node:stream/promises'

import * as grpc from '@grpc/grpc-js'
import * as protoLoader from '@grpc/proto-loader'

// Resolve the Protobuf Definition (relative to this file, so the lab can be started from any directory)
const SERVICE_PROTO = path.join(import.meta.dirname, 'sample.proto')

// Downloaded files are saved here
const DOWNLOADS_DIR = path.join(import.meta.dirname, 'files', 'downloads')

const packageDefinition = protoLoader.loadSync(SERVICE_PROTO, {
  keepCase: true
})

const serviceProto = grpc.loadPackageDefinition(packageDefinition)

// Initialize the gRPC client
const client = new serviceProto.file.FileDownloadService('localhost:50051', grpc.credentials.createInsecure())

// Invoke the Service operation/function and get a Readable stream back
const call = client.download({ fileName: 'image.jpeg' })

await fs.promises.mkdir(DOWNLOADS_DIR, { recursive: true })

try {
  // Write the chunks obtained from the server onto the file. pipeline() takes care of backpressure
  // and completes once the server ends the call, which signifies that the whole file has been downloaded.
  await pipeline(
    call,
    async function* (messages) {
      for await (const { chunk } of messages) yield chunk
    },
    fs.createWriteStream(path.join(DOWNLOADS_DIR, 'landscape.jpeg'))
  )

  console.info('File has been downloaded successfully')
} catch (err) {
  console.error('Download failed:', err.details ?? err.message)
} finally {
  client.close()
}
