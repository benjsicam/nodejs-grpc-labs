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
const client = new serviceProto.math.SubtractionService('localhost:50051', grpc.credentials.createInsecure())

// Invoke the Service operation/function
client.subtract({ minuend: 2890.5, subtrahend: 882.3 }, (err, response) => {
  client.close()

  if (err) return console.error(err)

  console.log('The difference is:', response.difference)
})
