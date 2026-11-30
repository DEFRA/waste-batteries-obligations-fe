// TEMPORARY. Delete this folder to remove the manual obligation calculation page.
// The scheme id matches the submissions test page batches. Update json restores
// that scheme for 2026. Calc obligation sends these fields as query parameters.
// A request does not post a calculation body.

const exampleYear = 2026
const schemeOrgId = '674a1b2c3d4e5f6789012345'

export const defaultExampleKind = 'full'

export const exampleKinds = [{ value: 'full', text: 'Full key' }]

function pretty(value) {
  return JSON.stringify(value, null, 2)
}

function fullKey() {
  return {
    schemeOrgId,
    compliancePeriodYear: exampleYear
  }
}

const builders = {
  full: fullKey
}

export function buildExampleCalculation(kind = defaultExampleKind) {
  const build = builders[kind] ?? builders[defaultExampleKind]
  return pretty(build())
}
