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
const track = (call, callback) => {
  let count = 0

  // Write to log for every location received from client
  call.on('data', (location) => {
    const { lat, lng } = location

    count++
    console.info(`Location received. Latitude: ${lat}, Longitude: ${lng}`)
  })

  // Once all locations have already been received, send a response
  call.on('end', () => {
    callback(null, {
      status: `${count} locations received.`
    })
  })
}

// Server Setup
const server = new grpc.Server()

// Add Service Implementation to Server
server.addService(serviceProto.location.LocationTrackingService.service, { track })

// Start the gRPC Server (since @grpc/grpc-js 1.10, bindAsync starts the server; calling server.start() is no longer needed)
server.bindAsync('0.0.0.0:50051', grpc.ServerCredentials.createInsecure(), (err, port) => {
  if (err) return console.error(err)

  console.info(`gRPC Server is now listening on port ${port}`)
})
