import path from 'node:path'

import * as grpc from '@grpc/grpc-js'
import * as protoLoader from '@grpc/proto-loader'

// Resolve the Protobuf Definition (relative to this file, so the lab can be started from any directory)
const SERVICE_PROTO = path.join(import.meta.dirname, 'sample.proto')

const packageDefinition = protoLoader.loadSync(SERVICE_PROTO, {
  keepCase: true
})

const serviceProto = grpc.loadPackageDefinition(packageDefinition)

// Initialize the gRPC client
const client = new serviceProto.streaming.LoremIpsumService('localhost:50051', grpc.credentials.createInsecure())

// Invoke the Service operation/function to get the stream
const stream = client.generate({ numOfParagraphs: 8 })

stream.on('data', (result) => {
  console.info(result.paragraph)
})

stream.on('end', () => {
  console.info('All paragraphs have been generated.')
})

// Errors (e.g. the server is unavailable) are emitted on the stream
stream.on('error', (err) => {
  console.error(err)
})

// Emitted once the call has finished, successfully or not
stream.on('status', () => {
  client.close()
})
