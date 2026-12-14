import path from 'node:path'

import * as grpc from '@grpc/grpc-js'
import * as protoLoader from '@grpc/proto-loader'

// Resolve the Protobuf Definition (relative to this file, so the lab can be started from any directory)
const SERVICE_PROTO = path.join(import.meta.dirname, 'sample.proto')

const packageDefinition = protoLoader.loadSync(SERVICE_PROTO, {
  keepCase: true
})

const serviceProto = grpc.loadPackageDefinition(packageDefinition)

// Service Implementation
const subtract = ({ request }, callback) => {
  const { minuend, subtrahend } = request

  callback(null, {
    difference: minuend - subtrahend
  })
}

// Server Setup
const server = new grpc.Server()

// Add Service Implementation to Server
server.addService(serviceProto.math.SubtractionService.service, { subtract })

// Start the gRPC Server (since @grpc/grpc-js 1.10, bindAsync starts the server; calling server.start() is no longer needed)
server.bindAsync('0.0.0.0:50051', grpc.ServerCredentials.createInsecure(), (err, port) => {
  if (err) return console.error(err)

  console.info(`gRPC Server is now listening on port ${port}`)
})
