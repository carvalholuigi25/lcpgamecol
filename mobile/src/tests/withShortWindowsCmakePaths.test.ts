type FakeConfig = {
  modResults: { contents: string };
  applyGradleMod?: (config: FakeConfig) => FakeConfig;
};

jest.mock('expo/config-plugins', () => ({
  withProjectBuildGradle: (config: FakeConfig, action: (config: FakeConfig) => FakeConfig) => {
    config.applyGradleMod = action;
    return config;
  },
}));

const withShortWindowsCmakePaths = jest.requireActual(
  '../../plugins/withShortWindowsCmakePaths',
) as (config: FakeConfig) => FakeConfig;

describe('withShortWindowsCmakePaths', () => {
  it('sets CMake 3.5 policy compatibility when using CMake 4 or newer', () => {
    const config: FakeConfig = { modResults: { contents: '' } };

    withShortWindowsCmakePaths(config);

    expect(config.applyGradleMod).toBeDefined();
    const updated = config.applyGradleMod?.(config);
    expect(updated?.modResults.contents).toContain(
      "android.defaultConfig.externalNativeBuild.cmake.arguments.add('-DCMAKE_POLICY_VERSION_MINIMUM=3.5')",
    );
  });

  it('updates the existing generated Gradle block to the correct CMake DSL location', () => {
    const config: FakeConfig = {
      modResults: {
        contents: `// Keep native CMake builds working with long Windows paths
if (lcpCmakeVersion) {
      android.externalNativeBuild.cmake.version = lcpCmakeVersion
      android.externalNativeBuild.cmake.arguments.add('-DCMAKE_POLICY_VERSION_MINIMUM=3.5')
    }`,
      },
    };

    withShortWindowsCmakePaths(config);

    const updated = config.applyGradleMod?.(config);
    const policyArgument =
      "android.defaultConfig.externalNativeBuild.cmake.arguments.add('-DCMAKE_POLICY_VERSION_MINIMUM=3.5')";
    expect(updated?.modResults.contents).toContain(policyArgument);
    expect(updated?.modResults.contents).not.toContain(
      'android.externalNativeBuild.cmake.arguments.add',
    );

    withShortWindowsCmakePaths(config);
    const reapplied = config.applyGradleMod?.(config);
    expect(reapplied?.modResults.contents.match(/CMAKE_POLICY_VERSION_MINIMUM/g)).toHaveLength(1);
  });
});
