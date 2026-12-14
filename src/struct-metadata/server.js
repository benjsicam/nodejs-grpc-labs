// The generated message classes register themselves on the global `proto` namespace
require('google-protobuf/google/protobuf/struct_pb.js')
require('./codegen/sample_pb.js')

const grpc = require('@grpc/grpc-js')
const { faker } = require('@faker-js/faker')

const services = require('./codegen/sample_grpc_pb')

// Service Implementation
const create = ({ request }, callback) => {
  const entity = {
    id: faker.number.int({ max: 999999 }),
    name: request.getName(),
    metadata: request.getMetadata().toJavaScript()
  }

  console.info('Entity Created', entity)

  const response = new proto.entity.Entity()

  response.setId(entity.id)
  response.setName(entity.name)
  response.setMetadata(proto.google.protobuf.Struct.fromJavaScript(entity.metadata))

  callback(null, response)
}

// Server Setup
const server = new grpc.Server()

// Add Service Implementation to Server
server.addService(services.EntityServiceService, { create })

// Start the gRPC Server (since @grpc/grpc-js 1.10, bindAsync starts the server; calling server.start() is no longer needed)
server.bindAsync('0.0.0.0:50051', grpc.ServerCredentials.createInsecure(), (err, port) => {
  if (err) return console.error(err)

  console.info(`gRPC Server is now listening on port ${port}`)
})
