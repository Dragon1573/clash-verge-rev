import { pathToFileURL } from 'node:url'

export function getBaseVersion(version) {
  return version
    .replace(/-(alpha|beta|rc|daily)(\.\d+)?/i, '')
    .replace(/\+[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)*/g, '')
}

export function dailyVersion(version, commit, date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const month = parts.find((part) => part.type === 'month').value
  const day = parts.find((part) => part.type === 'day').value
  return `${getBaseVersion(version)}-daily.${Number(`${month}${day}`)}+${commit}`
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const [version, commit] = process.argv.slice(2)
  if (!version || !commit) {
    console.error('Version and commit are required')
    process.exitCode = 1
  } else {
    console.log(dailyVersion(version, commit))
  }
}
