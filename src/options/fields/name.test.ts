import { name } from './name';
import { DEFAULT_APP_NAME } from '../../constants';
import { sanitizeFilename } from '../../utils/sanitizeFilename';

jest.mock('./../../utils/sanitizeFilename');

const NAME_PARAMS_PROVIDED = {
  packager: {
    name: 'appname',
    targetUrl: 'https://google.com',
    platform: 'linux',
  },
};
const NAME_PARAMS_NEEDS_HOST = {
  packager: {
    targetUrl: 'https://google.com',
    platform: 'mac',
  },
};
beforeAll(() => {
  (sanitizeFilename as jest.Mock).mockImplementation(
    (_, filename: string) => filename,
  );
});

describe('app name resolution', () => {
  test('explicit --name wins over the site host', async () => {
    const result = await name(NAME_PARAMS_PROVIDED);
    expect(result).toBe(NAME_PARAMS_PROVIDED.packager.name);
  });

  test('defaults to the site host name when --name is not provided', async () => {
    const result = await name(NAME_PARAMS_NEEDS_HOST);
    expect(result).toBe('Google');
  });

  test('defaults to the site host name when --name is empty', async () => {
    const result = await name({
      packager: {
        name: '',
        targetUrl: 'https://www.youtube.com/watch',
        platform: 'mac',
      },
    });
    expect(result).toBe('Youtube');
  });

  test('falls back to the generic default only when the URL has no host', async () => {
    const result = await name({
      packager: { targetUrl: 'some url', platform: 'whatever' },
    });
    expect(result).toBe(DEFAULT_APP_NAME);
  });

  test('it should call sanitize filename', async () => {
    const result = await name(NAME_PARAMS_PROVIDED);
    expect(sanitizeFilename).toHaveBeenCalledWith(
      NAME_PARAMS_PROVIDED.packager.platform,
      result,
    );
  });
});
