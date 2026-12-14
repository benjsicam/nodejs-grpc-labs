import path from 'node:path'
import readline from 'node:readline'

import * as grpc from '@grpc/grpc-js'
import * as protoLoader from '@grpc/proto-loader'

// Resolve the Protobuf Definition (relative to this file, so the lab can be started from any directory)
const SERVICE_PROTO = path.join(import.meta.dirname, 'sample.proto')

const packageDefinition = protoLoader.loadSync(SERVICE_PROTO, {
  keepCase: true
})

const serviceProto = grpc.loadPackageDefinition(packageDefinition)

// Initialize the gRPC client
const client = new serviceProto.chat.ChatService('localhost:50051', grpc.credentials.createInsecure())

const clientUi = readline.createInterface({
  input: process.stdin,
  output: process.stdout
})

// Ctrl+C leaves the chat gracefully (closing the interface ends the loop below)
clientUi.on('SIGINT', () => clientUi.close())

// Read the input line by line. The iterator is created up front so that no line is missed, even when input is piped in.
const lines = clientUi[Symbol.asyncIterator]()

clientUi.setPrompt("What's your name? ")
clientUi.prompt()

const { value: userName = '' } = await lines.next()

// Identify the user through call metadata
const metadata = new grpc.Metadata()
metadata.set('user', userName.trim())

// Open the duplex stream: we write our messages to it and read everyone else's from it
const call = client.join(metadata)

console.info('Joined the chat. Type a message and press Enter to send it, or type "exit" to leave.')

call.on('data', ({ user, message }) => {
  console.info(`${user}: ${message}`)
})

call.on('error', (err) => {
  console.error(`Disconnected: ${err.details}`)
})

// Emitted once the call has finished, successfully or not
call.on('status', () => {
  clientUi.close()
  client.close()
})

// Typing "exit", pressing Ctrl+C or Ctrl+D, or reaching the end of piped input leaves the chat
for await (const text of lines) {
  if (text === 'exit') break

  if (text.trim()) call.write({ message: text })
}

// Ending our side of the stream tells the server we left. It then ends its side, which finishes the call.
call.end()
