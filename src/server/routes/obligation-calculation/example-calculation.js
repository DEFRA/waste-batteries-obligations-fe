// TEMPORARY. Delete this folder to remove the manual obligation calculation page.
// The scheme id matches the submissions test page single-member batch. Update json
// restores the selected example. Calc obligation and Get calculations send these
// fields as query parameters. A request does not post a calculation body.
// A year reads every stored version for that year. A scheme narrows the year to one scheme.

const exampleYear = 2026
const schemeOrgId = '674a1b2c3d4e5f6789012345'
const dottedLine = '....................'

export const defaultExampleKind = 'full'

const separator = { separator: true, text: dottedLine }

export const exampleKinds = [
  { value: 'full', text: 'Calc obligation' },
  separator,
  { value: 'get-year', text: 'Get with no scheme id' },
  { value: 'get-scheme', text: 'Get with scheme id' }
]

function pretty(value) {
  return JSON.stringify(value, null, 2)
}

function fullKey() {
  return {
    schemeOrgId,
    compliancePeriodYear: exampleYear
  }
}

function yearOnly() {
  return {
    compliancePeriodYear: exampleYear
  }
}

const builders = {
  full: fullKey,
  'get-year': yearOnly,
  'get-scheme': fullKey
}

export function buildExampleCalculation(kind = defaultExampleKind) {
  const build = builders[kind] ?? builders[defaultExampleKind]
  return pretty(build())
}
