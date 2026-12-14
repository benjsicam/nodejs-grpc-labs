// The generated message classes register themselves on the global `proto` namespace
require('google-protobuf/google/protobuf/struct_pb.js')
require('./codegen/sample_pb.js')

const grpc = require('@grpc/grpc-js')
const { faker } = require('@faker-js/faker')

const services = require('./codegen/sample_grpc_pb')

// Initialize the gRPC client
const client = new services.EntityServiceClient('localhost:50051', grpc.credentials.createInsecure())

const entity = new proto.entity.Entity()
entity.setName(faker.person.firstName())

// Struct.fromJavaScript converts a plain (JSON-like) object into a google.protobuf.Struct message
entity.setMetadata(
  proto.google.protobuf.Struct.fromJavaScript({
    email: faker.internet.email(),
    isMember: faker.datatype.boolean(),
    license: faker.number.int({ max: 999999 }),
    location: {
      lat: faker.location.latitude(),
      lng: faker.location.longitude()
    },
    restrictions: [1, '12', true]
  })
)

// Invoke the Service operation/function
client.create(entity, (err, response) => {
  client.close()

  if (err) return console.error(err)

  const entity = {
    id: response.getId(),
    name: response.getName(),
    // ...and toJavaScript converts it back into a plain object
    metadata: response.getMetadata().toJavaScript()
  }

  console.log('Entity Created', entity)
})
