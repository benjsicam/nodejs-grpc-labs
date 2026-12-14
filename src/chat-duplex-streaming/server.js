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

// The name the server's own announcements are sent under
const SERVER_NAME = 'Server'

// Connected users and their open duplex streams
const users = new Map()

// Broadcast a message to every connected user except the sender
const broadcast = (sender, message) => {
  for (const [user, stream] of users) {
    if (user === sender) continue

    stream.write({ user: sender, message })
  }
}

// Remove a user from the chat. Safe to call more than once for the same stream.
const leave = (user, call) => {
  if (users.get(user) !== call) return

  users.delete(user)
  broadcast(SERVER_NAME, `${user} has left the chat.`)
}

const join = (call) => {
  // Metadata values are arrays, since a key may be sent more than once
  const [user] = call.metadata.get('user')

  if (!user) {
    return call.emit('error', { code: grpc.status.INVALID_ARGUMENT, details: 'A "user" metadata entry is required to join the chat.' })
  }

  // "Server" is reserved for the server's own announcements
  if (users.has(user) || user === SERVER_NAME) {
    return call.emit('error', { code: grpc.status.ALREADY_EXISTS, details: `The name "${user}" is already taken.` })
  }

  users.set(user, call)
  console.info(`${user} has joined the chat.`)
  broadcast(SERVER_NAME, `${user} has joined the chat.`)

  // Every message the client writes on its stream is relayed to the other users
  call.on('data', ({ message }) => {
    broadcast(user, message)
  })

  // The client ended its side of the stream: remove the user and end the server's side too
  call.on('end', () => {
    leave(user, call)
    call.end()
  })

  // The client went away without ending the stream (e.g. it was killed)
  call.on('cancelled', () => {
    leave(user, call)
  })
}

// Server Setup
const server = new grpc.Server()

// Add Service Implementation to Server
server.addService(serviceProto.chat.ChatService.service, { join })

// Start the gRPC Server (since @grpc/grpc-js 1.10, bindAsync starts the server; calling server.start() is no longer needed)
server.bindAsync('0.0.0.0:50051', grpc.ServerCredentials.createInsecure(), (err, port) => {
  if (err) return console.error(err)

  console.info(`gRPC Server is now listening on port ${port}`)
})
