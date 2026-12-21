import { icon } from './icon';
import { AppOptions } from '../../../shared/src/options/model';
import { name } from './name';

type OptionPostprocessor = {
  namespace: 'nativefier' | 'packager';
  option: 'icon' | 'name';
  processor: (options: AppOptions) => Promise<string | undefined>;
};

// No userAgent postprocessor: Tauri webviews serve the honest platform
// UA natively (see optionsMain deprecation warnings).
const OPTION_POSTPROCESSORS: OptionPostprocessor[] = [
  { namespace: 'packager', option: 'icon', processor: icon },
  { namespace: 'packager', option: 'name', processor: name },
];

export async function processOptions(options: AppOptions): Promise<AppOptions> {
  const processedOptions = await Promise.all(
    OPTION_POSTPROCESSORS.map(async ({ namespace, option, processor }) => {
      const result = await processor(options);
      return {
        namespace,
        option,
        result,
      };
    }),
  );

  for (const { namespace, option, result } of processedOptions) {
    if (
      result &&
      namespace in options &&
      options[namespace] &&
      option in options[namespace]
    ) {
      // @ts-expect-error We're fiddling with objects at the string key level, which TS doesn't support well.
      options[namespace][option] = result;
    }
  }
  return options;
}
