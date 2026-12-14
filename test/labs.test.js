import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { after, before, describe, it } from 'node:test'

import { LABS_DIR, runClient, spawnLab, startServer, waitFor } from './helpers.js'

// Each lab's server listens on the same port, so labs are tested one at a time (see `--test-concurrency=1` in package.json)
const withServer = (lab, fn) => {
  describe(lab, () => {
    let server

    before(async () => {
      server = await startServer(lab)
    })

    after(async () => {
      await server?.stop()
    })

    fn(() => server)
  })
}

withServer('unary', () => {
  it('returns the difference of two numbers', async () => {
    const { code, stdout } = await runClient('unary')

    assert.equal(code, 0)
    assert.match(stdout, /The difference is: 2008\.2\d*/)
  })
})

withServer('client-streaming', (server) => {
  it('streams locations to the server and gets a single response', async () => {
    const { code, stdout } = await runClient('client-streaming')

    assert.equal(code, 0)

    const [, count] = stdout.match(/Response: (\d+) locations received\./)
    assert.ok(count >= 5 && count <= 20)

    await waitFor(server().output, ({ stdout }) => stdout.split('Location received.').length - 1 === Number(count))
  })
})

withServer('server-streaming', () => {
  it('receives a stream of paragraphs', async () => {
    const { code, stdout } = await runClient('server-streaming')

    assert.equal(code, 0)

    const lines = stdout.trim().split('\n')
    assert.equal(lines.length, 9)
    assert.equal(lines.at(-1), 'All paragraphs have been generated.')
  })
})

withServer('struct-metadata', () => {
  it('round-trips a google.protobuf.Struct', async () => {
    const { code, stdout } = await runClient('struct-metadata')

    assert.equal(code, 0)
    assert.match(stdout, /Entity Created/)
    assert.match(stdout, /isMember: (true|false)/)
    assert.match(stdout, /restrictions: \[ 1, '12', true \]/)
  })
})

withServer('chat-duplex-streaming', () => {
  it('relays messages between users over a duplex stream', async () => {
    // Alice joins and stays connected
    const alice = spawnLab('chat-duplex-streaming', 'client.js')
    alice.child.stdin.write('Alice\n')

    await waitFor(alice.output, ({ stdout }) => stdout.includes('Joined the chat'), { what: 'Alice to join' })

    // Bob joins, says hello, and leaves (the end of his input ends his stream)
    const bob = await runClient('chat-duplex-streaming', { input: 'Bob\nHello, Alice!\n' })

    assert.equal(bob.code, 0)
    assert.match(bob.stdout, /Joined the chat/)

    await waitFor(alice.output, ({ stdout }) => stdout.includes('Bob has left the chat.'), { what: 'Bob to leave' })

    const aliceLines = alice.output.stdout.split('\n')
    assert.ok(aliceLines.includes('Server: Bob has joined the chat.'))
    assert.ok(aliceLines.includes('Bob: Hello, Alice!'))

    alice.child.stdin.end('exit\n')
    const [code] = await new Promise((resolve) => alice.child.once('exit', (...args) => resolve(args)))
    assert.equal(code, 0)
  })

  it('rejects a name that is already taken', async () => {
    const carol = spawnLab('chat-duplex-streaming', 'client.js')
    carol.child.stdin.write('Carol\n')

    await waitFor(carol.output, ({ stdout }) => stdout.includes('Joined the chat'), { what: 'Carol to join' })

    // Give the server a moment to register Carol before the second Carol joins
    await new Promise((resolve) => setTimeout(resolve, 200))

    const impostor = await runClient('chat-duplex-streaming', { input: 'Carol\n' })
    assert.match(impostor.stderr, /The name "Carol" is already taken\./)

    carol.child.stdin.end('exit\n')
  })

  it('reserves the "Server" name for announcements', async () => {
    const impostor = await runClient('chat-duplex-streaming', { input: 'Server\n' })

    assert.match(impostor.stderr, /The name "Server" is already taken\./)
  })
})

withServer('streaming-file-upload', () => {
  const uploaded = path.join(LABS_DIR, 'streaming-file-upload', 'files', 'uploads', 'landscape.jpeg')

  after(() => fs.rmSync(path.dirname(uploaded), { recursive: true, force: true }))

  it('uploads a file in chunks', async () => {
    const { code, stdout } = await runClient('streaming-file-upload')

    assert.equal(code, 0)
    assert.match(stdout, /Upload Status: SUCCESS/)
    assert.deepEqual(fs.readFileSync(uploaded), fs.readFileSync(path.join(LABS_DIR, 'streaming-file-upload', 'files', 'image.jpeg')))
  })
})

withServer('streaming-file-download', () => {
  const downloaded = path.join(LABS_DIR, 'streaming-file-download', 'files', 'downloads', 'landscape.jpeg')

  after(() => fs.rmSync(path.dirname(downloaded), { recursive: true, force: true }))

  it('downloads a file in chunks', async () => {
    const { code, stdout } = await runClient('streaming-file-download')

    assert.equal(code, 0)
    assert.match(stdout, /File has been downloaded successfully/)
    assert.deepEqual(fs.readFileSync(downloaded), fs.readFileSync(path.join(LABS_DIR, 'streaming-file-download', 'files', 'image.jpeg')))
  })
})
