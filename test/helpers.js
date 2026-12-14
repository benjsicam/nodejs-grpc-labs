import { spawn } from 'node:child_process'
import { once } from 'node:events'
import path from 'node:path'

export const LABS_DIR = path.join(import.meta.dirname, '..', 'src')

// Collects a child process' output so tests can assert on it
const collect = (child) => {
  const output = { stdout: '', stderr: '' }

  child.stdout.setEncoding('utf8').on('data', (data) => (output.stdout += data))
  child.stderr.setEncoding('utf8').on('data', (data) => (output.stderr += data))

  return output
}

// Waits until `predicate(output)` is true, or fails after `timeout` ms
export const waitFor = async (output, predicate, { timeout = 10_000, what = 'output' } = {}) => {
  const start = Date.now()

  while (!predicate(output)) {
    if (Date.now() - start > timeout)
      throw new Error(`Timed out waiting for ${what}.\nstdout:\n${output.stdout}\nstderr:\n${output.stderr}`)

    await new Promise((resolve) => setTimeout(resolve, 25))
  }
}

// Runs a lab's script (e.g. `server.js`) from a directory other than the lab's own, to make sure paths resolve correctly
export const spawnLab = (lab, script) => {
  const child = spawn(process.execPath, [path.join(LABS_DIR, lab, script)], { cwd: path.join(LABS_DIR, '..'), stdio: 'pipe' })
  const output = collect(child)

  return { child, output }
}

// Starts a lab's server and resolves once it is listening. Call `stop()` when done.
export const startServer = async (lab) => {
  const { child, output } = spawnLab(lab, 'server.js')

  await waitFor(output, ({ stdout }) => stdout.includes('listening on port'), { what: `the ${lab} server to start` })

  return {
    output,
    stop: async () => {
      if (child.exitCode !== null) return

      child.kill()
      await once(child, 'exit')
    }
  }
}

// Runs a lab's client to completion, optionally writing `input` to its stdin
export const runClient = async (lab, { input, timeout = 10_000 } = {}) => {
  const { child, output } = spawnLab(lab, 'client.js')

  if (input !== undefined) child.stdin.end(input)

  const timer = setTimeout(() => child.kill(), timeout)
  // 'close' (unlike 'exit') fires once the child's stdout and stderr have been fully read
  const [code] = await once(child, 'close')
  clearTimeout(timer)

  return { code, ...output }
}
