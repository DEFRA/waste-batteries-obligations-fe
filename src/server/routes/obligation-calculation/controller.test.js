import { vi } from 'vitest'

import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { obligationCalculationPage } from './controller.js'

import {
  buildExampleCalculation,
  defaultExampleKind,
  exampleKinds
} from './example-calculation.js'

function extractCrumb(html) {
  return html.match(/name="crumb" value="([^"]+)"/)?.[1]
}

function cookieHeader(setCookie) {
  return setCookie.map((cookie) => cookie.split(';')[0]).join('; ')
}

function schemeOrgId(html) {
  return html.match(/schemeOrgId(?:&quot;|"): (?:&quot;|")([0-9a-f]{24})/)?.[1]
}

const signedIn = {
  strategy: 'session',
  credentials: {
    id: 'user-123',
    sessionId: 'sid',
    scope: ['user'],
    accessToken: 'access-token'
  }
}

const jsonHeaders = {
  accept: 'application/json',
  authorization: 'Bearer access-token'
}

describe('#obligationCalculationController', () => {
  const originalFetch = globalThis.fetch
  let server

  async function signedInPost(payload) {
    const getResponse = await server.inject({
      method: 'GET',
      url: '/obligation-calculation',
      auth: signedIn
    })

    return server.inject({
      method: 'POST',
      url: '/obligation-calculation',
      headers: {
        cookie: cookieHeader(getResponse.headers['set-cookie'])
      },
      payload: {
        ...payload,
        crumb: extractCrumb(getResponse.result)
      },
      auth: signedIn
    })
  }

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    globalThis.fetch = originalFetch
    await server.stop({ timeout: 0 })
  })

  beforeEach(() => {
    globalThis.fetch = originalFetch
  })

  test('Should redirect signed-out users to sign in', async () => {
    const { headers, statusCode } = await server.inject({
      method: 'GET',
      url: '/obligation-calculation'
    })

    expect(statusCode).toBe(302)
    expect(headers.location).toBe(
      '/auth/sign-in?redirect=%2Fobligation-calculation'
    )
  })

  test('Should render an example request for signed-in users', async () => {
    const { result, statusCode } = await server.inject({
      method: 'GET',
      url: '/obligation-calculation',
      auth: signedIn
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('Obligation calculation test page')
    expect(result).toContain('obligation-calculation-temporary-banner')
    expect(result).toContain('>Obligation calculation</h1>')
    expect(result).toContain(
      'This screen is only for trying the obligation calculations API. It is not part of the live service and will be removed prior to go live.'
    )
    expect(result).toContain('Request JSON')
    expect(result).toContain('rows="12"')
    expect(result).not.toContain('data-scroll-to')
    expect(result).toContain(
      'formaction="/obligation-calculation#request-json"'
    )
    expect(result).toContain(
      'formaction="/obligation-calculation#calc-obligation"'
    )
    expect(result).toContain(
      'formaction="/obligation-calculation#get-calculations"'
    )
    expect(result).toContain('>Calc obligation</button>')
    expect(result).toContain('>Get calculations</button>')
    expect(result).not.toContain('>Create</button>')
    expect(result).not.toContain('>Add version</button>')
    expect(result).toContain('674a1b2c3d4e5f6789012345')
    expect(result.match(/<option /g)).toHaveLength(4)
    expect(result).toContain('value="full" selected>Calc obligation')
    expect(result).toContain('<option disabled>....................')
    expect(result).toContain('value="get-year">Get with no scheme id')
    expect(result).toContain('value="get-scheme">Get with scheme id')
    expect(result).not.toContain('Omitted key')
    expect(result).toContain('Update json')
    expect(schemeOrgId(result)).toBe('674a1b2c3d4e5f6789012345')
    expect(result).toContain('compliancePeriodYear')
    expect(result).toContain('2026')
    expect(result).toContain('name="crumb"')
  })

  test('Should restore the submissions scheme', async () => {
    const fetchMock = vi.fn()
    globalThis.fetch = fetchMock

    const getResponse = await server.inject({
      method: 'GET',
      url: '/obligation-calculation',
      auth: signedIn
    })

    const { result, statusCode } = await server.inject({
      method: 'POST',
      url: '/obligation-calculation',
      headers: {
        cookie: cookieHeader(getResponse.headers['set-cookie'])
      },
      payload: {
        crumb: extractCrumb(getResponse.result),
        intent: 'update-json',
        exampleKind: 'full',
        calculationJson:
          '{"schemeOrgId":"aaaaaaaaaaaaaaaaaaaaaaaa","compliancePeriodYear":2024}',
        responseStatusCode: '200',
        responseStatusText: 'OK',
        responseBody: '{"id":"kept-response"}'
      },
      auth: signedIn
    })

    expect(statusCode).toBe(statusCodes.ok)
    const textarea = result.match(
      /id="calculationJson"[^>]*>([\s\S]*?)<\/textarea>/
    )?.[1]

    expect(schemeOrgId(result)).toBe('674a1b2c3d4e5f6789012345')
    expect(textarea).not.toContain('aaaaaaaaaaaaaaaaaaaaaaaa')
    expect(textarea).toContain('2026')
    expect(result).toContain('value="full" selected')
    expect(result).toContain('data-scroll-to="request-json"')
    expect(result).toContain('200 OK')
    expect(result).toContain('kept-response')
    expect(result).toContain('name="responseStatusCode" value="200"')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  test('Should restore a year-only get example', async () => {
    const { result, statusCode } = await signedInPost({
      intent: 'update-json',
      exampleKind: 'get-year',
      calculationJson:
        '{"schemeOrgId":"674a1b2c3d4e5f6789012345","compliancePeriodYear":2024}'
    })

    expect(statusCode).toBe(statusCodes.ok)
    const textarea = result.match(
      /id="calculationJson"[^>]*>([\s\S]*?)<\/textarea>/
    )?.[1]

    expect(textarea).not.toContain('schemeOrgId')
    expect(textarea).toContain('2026')
    expect(result).toContain('value="get-year" selected')
    expect(result).toContain('data-scroll-to="request-json"')
  })

  test('Should restore a scheme get example', async () => {
    const { result, statusCode } = await signedInPost({
      intent: 'update-json',
      exampleKind: 'get-scheme',
      calculationJson: '{"compliancePeriodYear":2024}'
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(schemeOrgId(result)).toBe('674a1b2c3d4e5f6789012345')
    expect(result).toContain('value="get-scheme" selected')
    expect(result).toContain('2026')
  })

  test('Should show the API status and body after calculating', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      Response.json(
        [
          {
            id: '674a1b2c3d4e5f6789012347',
            compliancePeriodYear: 2026,
            version: 1,
            isCurrent: true
          }
        ],
        { status: 200, statusText: 'OK' }
      )
    )
    globalThis.fetch = fetchMock

    const calculationJson = JSON.stringify({
      schemeOrgId: '674a1b2c3d4e5f6789012345',
      compliancePeriodYear: 2026
    })

    const { result, statusCode } = await signedInPost({
      intent: 'calculate',
      calculationJson
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('200 OK')
    expect(result).toContain('data-scroll-to="calc-obligation"')
    expect(result).toContain('674a1b2c3d4e5f6789012347')
    expect(result).toMatch(/version(?:&quot;|"): 1/)

    const [url, options] = fetchMock.mock.calls[0]
    expect(url.pathname).toBe('/obligation-calculations')
    expect(url.searchParams.get('schemeOrgId')).toBe('674a1b2c3d4e5f6789012345')
    expect(url.searchParams.get('compliancePeriodYear')).toBe('2026')
    expect(options).toEqual({
      method: 'POST',
      headers: jsonHeaders
    })
  })

  test('Should get calculations for a year when the scheme is omitted', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      Response.json(
        [
          {
            id: '674a1b2c3d4e5f6789012347',
            schemeOrgId: '674a1b2c3d4e5f6789012345',
            compliancePeriodYear: 2026
          },
          {
            id: '674a1b2c3d4e5f6789012348',
            schemeOrgId: '674a1b2c3d4e5f6789012351',
            compliancePeriodYear: 2026
          }
        ],
        { status: 200, statusText: 'OK' }
      )
    )
    globalThis.fetch = fetchMock

    const { result, statusCode } = await signedInPost({
      intent: 'get',
      exampleKind: 'get-year',
      calculationJson: JSON.stringify({ compliancePeriodYear: 2026 })
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('200 OK')
    expect(result).toContain('data-scroll-to="get-calculations"')
    expect(result).toContain('674a1b2c3d4e5f6789012351')

    const [url, options] = fetchMock.mock.calls[0]
    expect(url.pathname).toBe('/obligation-calculations')
    expect(url.searchParams.has('schemeOrgId')).toBe(false)
    expect(url.searchParams.get('compliancePeriodYear')).toBe('2026')
    expect(options).toEqual({
      method: 'GET',
      headers: jsonHeaders
    })
  })

  test('Should get calculations for one scheme and year', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      Response.json(
        [
          {
            id: '674a1b2c3d4e5f6789012347',
            schemeOrgId: '674a1b2c3d4e5f6789012345',
            compliancePeriodYear: 2026
          }
        ],
        { status: 200, statusText: 'OK' }
      )
    )
    globalThis.fetch = fetchMock

    const { result, statusCode } = await signedInPost({
      intent: 'get',
      exampleKind: 'get-scheme',
      calculationJson: JSON.stringify({
        schemeOrgId: '674a1b2c3d4e5f6789012345',
        compliancePeriodYear: 2026
      })
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('200 OK')
    expect(result).toContain('data-scroll-to="get-calculations"')

    const [url, options] = fetchMock.mock.calls[0]
    expect(url.pathname).toBe('/obligation-calculations')
    expect(url.searchParams.get('schemeOrgId')).toBe('674a1b2c3d4e5f6789012345')
    expect(url.searchParams.get('compliancePeriodYear')).toBe('2026')
    expect(options.method).toBe('GET')
  })

  test('Should show an API error body without hiding the status code', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      Response.json(
        {
          title: 'Bad Request',
          errors: {
            submissions: [
              'No current POM submissions were found for this scheme in the years this submission affects.'
            ]
          }
        },
        { status: 400, statusText: 'Bad Request' }
      )
    )

    const { result, statusCode } = await signedInPost({
      intent: 'calculate',
      calculationJson:
        '{"schemeOrgId":"674a1b2c3d4e5f6789012345","compliancePeriodYear":2026}'
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('400 Bad Request')
    expect(result).toContain(
      'No current POM submissions were found for this scheme in the years this submission affects.'
    )
  })

  test('Should post with no query when the key is omitted', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        Response.json(
          { id: '674a1b2c3d4e5f6789012347', version: 1 },
          { status: 201, statusText: 'Created' }
        )
      )
    globalThis.fetch = fetchMock

    const { statusCode } = await signedInPost({
      intent: 'calculate',
      calculationJson: '{}'
    })

    expect(statusCode).toBe(statusCodes.ok)

    const [url] = fetchMock.mock.calls[0]
    expect(url.pathname).toBe('/obligation-calculations')
    expect(url.search).toBe('')
  })

  test('Should leave null fields off the query', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        Response.json({ id: '674a1b2c3d4e5f6789012347' }, { status: 201 })
      )
    globalThis.fetch = fetchMock

    const { statusCode } = await signedInPost({
      intent: 'calculate',
      calculationJson: JSON.stringify({
        schemeOrgId: null,
        compliancePeriodYear: null
      })
    })

    expect(statusCode).toBe(statusCodes.ok)

    const [url] = fetchMock.mock.calls[0]
    expect(url.search).toBe('')
  })

  test('Should send blank fields as empty query values', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        Response.json({ title: 'Bad Request' }, { status: 400 })
      )
    globalThis.fetch = fetchMock

    const { statusCode } = await signedInPost({
      intent: 'calculate',
      calculationJson: JSON.stringify({
        schemeOrgId: '',
        compliancePeriodYear: ''
      })
    })

    expect(statusCode).toBe(statusCodes.ok)

    const [url] = fetchMock.mock.calls[0]
    expect(url.searchParams.get('schemeOrgId')).toBe('')
    expect(url.searchParams.get('compliancePeriodYear')).toBe('')
  })

  test('Should leave an object field and unknown properties off the query', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        Response.json({ id: '674a1b2c3d4e5f6789012347' }, { status: 201 })
      )
    globalThis.fetch = fetchMock

    const { statusCode } = await signedInPost({
      intent: 'calculate',
      calculationJson: JSON.stringify({
        schemeOrgId: { id: '674a1b2c3d4e5f6789012345' },
        compliancePeriodYear: 2026,
        regulatorNote: 'ignore me'
      })
    })

    expect(statusCode).toBe(statusCodes.ok)

    const [url] = fetchMock.mock.calls[0]
    expect(url.searchParams.has('schemeOrgId')).toBe(false)
    expect(url.searchParams.has('regulatorNote')).toBe(false)
    expect(url.searchParams.get('compliancePeriodYear')).toBe('2026')
  })

  test('Should send a trimmed scheme id without trimming it first', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        Response.json({ id: '674a1b2c3d4e5f6789012347' }, { status: 201 })
      )
    globalThis.fetch = fetchMock

    const { statusCode } = await signedInPost({
      intent: 'calculate',
      calculationJson: JSON.stringify({
        schemeOrgId: '  674a1b2c3d4e5f6789012345  ',
        compliancePeriodYear: 2026
      })
    })

    expect(statusCode).toBe(statusCodes.ok)

    const [url] = fetchMock.mock.calls[0]
    expect(url.searchParams.get('schemeOrgId')).toBe(
      '  674a1b2c3d4e5f6789012345  '
    )
  })

  test('Should send the scheme only', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        Response.json({ id: '674a1b2c3d4e5f6789012347' }, { status: 201 })
      )
    globalThis.fetch = fetchMock

    const { statusCode } = await signedInPost({
      intent: 'calculate',
      calculationJson: JSON.stringify({
        schemeOrgId: '674a1b2c3d4e5f6789012345'
      })
    })

    expect(statusCode).toBe(statusCodes.ok)

    const [url] = fetchMock.mock.calls[0]
    expect(url.searchParams.get('schemeOrgId')).toBe('674a1b2c3d4e5f6789012345')
    expect(url.searchParams.has('compliancePeriodYear')).toBe(false)
  })

  test('Should reject JSON that is not an object before calling the API', async () => {
    const fetchMock = vi.fn()
    globalThis.fetch = fetchMock

    const { result, statusCode } = await signedInPost({
      intent: 'calculate',
      calculationJson: '[1, 2]'
    })

    expect(statusCode).toBe(statusCodes.badRequest)
    expect(result).toContain('Enter valid JSON')
    expect(result).toContain('[1, 2]')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  test('Should reject JSON that cannot be parsed before calling the API', async () => {
    const fetchMock = vi.fn()
    globalThis.fetch = fetchMock

    const { result, statusCode } = await signedInPost({
      intent: 'calculate',
      calculationJson: '{not json'
    })

    expect(statusCode).toBe(statusCodes.badRequest)
    expect(result).toContain('Enter valid JSON')
    expect(result).toContain('{not json')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  test('Should say the request could not be read when the payload is invalid', async () => {
    const fetchMock = vi.fn()
    globalThis.fetch = fetchMock

    const withJson = await signedInPost({
      exampleKind: 'full',
      calculationJson: '{"kept":true}'
    })

    expect(withJson.statusCode).toBe(statusCodes.badRequest)
    expect(withJson.result).toContain('The request could not be read')
    expect(withJson.result).toMatch(/\{(?:&quot;|")kept(?:&quot;|"):true\}/)

    const withoutJson = await signedInPost({
      intent: 'nope'
    })

    expect(withoutJson.statusCode).toBe(statusCodes.badRequest)
    expect(withoutJson.result).toContain('The request could not be read')
    expect(withoutJson.result).toContain('name="calculationJson"')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  test('Should ask for JSON when the calculation is empty', async () => {
    const fetchMock = vi.fn()
    globalThis.fetch = fetchMock

    const { result, statusCode } = await signedInPost({
      intent: 'calculate'
    })

    expect(statusCode).toBe(statusCodes.badRequest)
    expect(result).toContain('Enter the JSON to calculate')
    expect(result).toContain('data-scroll-to="calc-obligation"')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  test('Should ask for JSON when the get is empty', async () => {
    const fetchMock = vi.fn()
    globalThis.fetch = fetchMock

    const { result, statusCode } = await signedInPost({
      intent: 'get',
      exampleKind: 'get-year'
    })

    expect(statusCode).toBe(statusCodes.badRequest)
    expect(result).toContain('Enter the JSON to get')
    expect(result).toContain('data-scroll-to="get-calculations"')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  test('Should drop a stored response when the status code is blank', async () => {
    const { result, statusCode } = await signedInPost({
      intent: 'update-json',
      exampleKind: 'full',
      responseStatusCode: '',
      responseStatusText: 'Created',
      responseBody: 'should-not-keep'
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).not.toContain('should-not-keep')
    expect(result).not.toContain('name="responseStatusCode"')
    expect(result).toContain('data-scroll-to="request-json"')
  })

  test('Should keep a response when the status text and body are missing', async () => {
    const { result, statusCode } = await signedInPost({
      intent: 'update-json',
      exampleKind: 'full',
      responseStatusCode: '201'
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('201')
    expect(result).toContain('name="responseStatusText" value=""')
    expect(result).toContain('name="responseBody" value=""')
  })

  test('Should show an empty API body', async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(
        new Response(null, { status: 204, statusText: 'No Content' })
      )

    const { result, statusCode } = await signedInPost({
      intent: 'calculate',
      calculationJson: '{"schemeOrgId":"674a1b2c3d4e5f6789012345"}'
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('204 No Content')
    expect(result).toContain('(empty body)')
  })

  test('Should show a non-JSON API body unchanged', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response('plain text', {
        status: 200,
        statusText: 'OK'
      })
    )

    const { result, statusCode } = await signedInPost({
      intent: 'calculate',
      calculationJson: '{"schemeOrgId":"674a1b2c3d4e5f6789012345"}'
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('200 OK')
    expect(result).toContain('plain text')
  })

  test('Should show a problem when the API call fails', async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('network down'))

    const { result, statusCode } = await signedInPost({
      intent: 'calculate',
      calculationJson: '{"schemeOrgId":"674a1b2c3d4e5f6789012345"}'
    })

    expect(statusCode).toBe(statusCodes.internalServerError)
    expect(result).toContain('There was a problem calling the API')
    expect(result).toContain('Error: Obligation calculation test page')
  })

  test('Should fall back when the example kind or JSON is missing', () => {
    const page = obligationCalculationPage(
      { plugins: { crumb: 'crumb-token' } },
      { exampleKind: 'not-a-kind' }
    )

    expect(page.exampleKind).toBe(defaultExampleKind)
    expect(page.calculationJson).toBe('')
    expect(page.crumb).toBe('crumb-token')
    expect(page.pageTitle).toBe('Obligation calculation test page')
    expect(page.heading).toBe('Obligation calculation')
    expect(page.temporaryLabel).toBe('Temporary test page')
    expect(page.breadcrumbs[1].text).toBe('Obligation calculation test page')
  })
})

function parsedExample(kind) {
  return JSON.parse(buildExampleCalculation(kind))
}

describe('#buildExampleCalculation', () => {
  test('Should fall back to the full example for an unknown kind', () => {
    const body = parsedExample('not-a-kind')

    expect(body.schemeOrgId).toBe('674a1b2c3d4e5f6789012345')
    expect(body.compliancePeriodYear).toBe(2026)
  })

  test('Should default to the submissions scheme for 2026', () => {
    const body = parsedExample()

    expect(defaultExampleKind).toBe('full')
    expect(body.schemeOrgId).toBe('674a1b2c3d4e5f6789012345')
    expect(body.compliancePeriodYear).toBe(2026)
    expect(parsedExample()).toEqual(body)
  })

  test('Should list the calculate example and the two get examples', () => {
    expect(exampleKinds.map((kind) => kind.text)).toEqual([
      'Calc obligation',
      '....................',
      'Get with no scheme id',
      'Get with scheme id'
    ])
  })

  test('Should build a year-only get request', () => {
    expect(parsedExample('get-year')).toEqual({
      compliancePeriodYear: 2026
    })
  })

  test('Should build a scheme get request', () => {
    expect(parsedExample('get-scheme')).toEqual({
      schemeOrgId: '674a1b2c3d4e5f6789012345',
      compliancePeriodYear: 2026
    })
  })
})
