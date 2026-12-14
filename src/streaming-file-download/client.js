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

// Write to a temporary file first, so a failed download never replaces an earlier one with a partial file
const filePath = path.join(DOWNLOADS_DIR, 'landscape.jpeg')
const tempPath = `${filePath}.part`

try {
  await fs.promises.mkdir(DOWNLOADS_DIR, { recursive: true })

  // Write the chunks obtained from the server onto the file. pipeline() takes care of backpressure
  // and completes once the server ends the call, which signifies that the whole file has been downloaded.
  await pipeline(
    call,
    async function* (messages) {
      for await (const { chunk } of messages) yield chunk
    },
    fs.createWriteStream(tempPath)
  )

  await fs.promises.rename(tempPath, filePath)

  console.info('File has been downloaded successfully')
} catch (err) {
  call.cancel()
  await fs.promises.rm(tempPath, { force: true })

  process.exitCode = 1
  console.error('Download failed:', err.details ?? err.message)
} finally {
  client.close()
}
