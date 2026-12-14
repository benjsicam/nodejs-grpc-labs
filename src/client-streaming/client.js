import path from 'node:path'

import * as grpc from '@grpc/grpc-js'
import * as protoLoader from '@grpc/proto-loader'

import { faker } from '@faker-js/faker'

// Resolve the Protobuf Definition (relative to this file, so the lab can be started from any directory)
const SERVICE_PROTO = path.join(import.meta.dirname, 'sample.proto')

const packageDefinition = protoLoader.loadSync(SERVICE_PROTO, {
  keepCase: true
})

const serviceProto = grpc.loadPackageDefinition(packageDefinition)

// Initialize the gRPC client
const client = new serviceProto.location.LocationTrackingService('localhost:50051', grpc.credentials.createInsecure())

// Invoke the Service operation/function. The callback receives the single response once the server replies.
const call = client.track((err, response) => {
  client.close()

  if (err) return console.error(err)

  console.log('Response:', response.status)
})

// Stream a random number of locations to the server
const numOfLocations = faker.number.int({ min: 5, max: 20 })

for (let i = 0; i < numOfLocations; i++) {
  call.write({
    lat: faker.location.latitude(),
    lng: faker.location.longitude()
  })
}

// Signal the server that the client is done streaming
call.end()
