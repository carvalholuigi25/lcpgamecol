const { withProjectBuildGradle } = require('expo/config-plugins');

const marker = '// Keep native CMake builds working with long Windows paths';
const cmakeVersionSetting = '      android.externalNativeBuild.cmake.version = lcpCmakeVersion';
const legacyCmakePolicyArgument =
  "android.externalNativeBuild.cmake.arguments.add('-DCMAKE_POLICY_VERSION_MINIMUM=3.5')";
const cmakePolicyArgument =
  "android.defaultConfig.externalNativeBuild.cmake.arguments.add('-DCMAKE_POLICY_VERSION_MINIMUM=3.5')";
const cmakePolicyCompatibility = [
  "      if (lcpCmakeVersion.tokenize('.')[0].toInteger() >= 4) {",
  `        ${cmakePolicyArgument}`,
  '      }',
].join('\n');

// On Windows:
//  1. Move CMake staging dirs to a short root (%USERPROFILE%\.cxx\<project>).
//  2. Use the newest installed SDK CMake >= 3.31 (bundles ninja >= 1.12, which
//     supports long paths). The default CMake 3.22.1 ships ninja 1.10.2, which
//     fails with "ninja: error: mkdir(...): No such file or directory" once
//     object paths exceed 260 chars (e.g. react-native-reanimated).
//     Override with the ANDROID_CMAKE_VERSION env var if needed.
const withShortWindowsCmakePaths = (config) =>
  withProjectBuildGradle(config, (config) => {
    let { contents } = config.modResults;
    if (contents.includes(marker)) {
      if (contents.includes(legacyCmakePolicyArgument)) {
        contents = contents.replace(legacyCmakePolicyArgument, cmakePolicyArgument);
      }
      if (!contents.includes(cmakePolicyArgument)) {
        if (!contents.includes(cmakeVersionSetting)) {
          throw new Error('Could not update the existing Windows CMake Gradle configuration.');
        }
        const lineEnding = contents.includes('\r\n') ? '\r\n' : '\n';
        const policyBlock = cmakePolicyCompatibility.split('\n').join(lineEnding);
        contents = contents.replace(cmakeVersionSetting, `${cmakeVersionSetting}${lineEnding}${policyBlock}`);
      }
      config.modResults.contents = contents;
      return config;
    }

    config.modResults.contents = `${contents.trimEnd()}

${marker}
def lcpIsWindows = System.getProperty('os.name').toLowerCase().contains('windows')
def lcpCmakeVersion = System.getenv('ANDROID_CMAKE_VERSION')
if (lcpIsWindows && !lcpCmakeVersion) {
  def localProps = new Properties()
  def localPropsFile = rootProject.file('local.properties')
  if (localPropsFile.exists()) localPropsFile.withInputStream { localProps.load(it) }
  def sdkDir = localProps.getProperty('sdk.dir') ?: System.getenv('ANDROID_HOME') ?: System.getenv('ANDROID_SDK_ROOT')
  def cmakeRoot = sdkDir ? new File(sdkDir, 'cmake') : null
  if (cmakeRoot?.isDirectory()) {
    def toParts = { String v -> v.tokenize('.').collect { it.isInteger() ? it.toInteger() : 0 } }
    def cmp = { a, b ->
      def pa = toParts(a), pb = toParts(b)
      for (int i = 0; i < Math.max(pa.size(), pb.size()); i++) {
        def d = (i < pa.size() ? pa[i] : 0) <=> (i < pb.size() ? pb[i] : 0)
        if (d != 0) return d
      }
      return 0
    }
    lcpCmakeVersion = cmakeRoot.listFiles()
      .findAll { it.isDirectory() && it.name ==~ /\\d+(\\.\\d+)+/ && cmp(it.name, '3.31.0') >= 0 }
      .collect { it.name }
      .max(cmp)
  }
}

subprojects { subproject ->
  def configureCmake = {
    if (!lcpIsWindows) return
    def android = subproject.extensions.getByName('android')
    def modulePath = subproject.path.replace(':', '_')
    def buildRoot = new File(
      System.getenv('USERPROFILE') ?: System.getenv('LOCALAPPDATA') ?: System.getProperty('java.io.tmpdir'),
      ".cxx/\${subproject.rootProject.name}"
    )
    android.externalNativeBuild.cmake.buildStagingDirectory = new File(buildRoot, modulePath)
    if (lcpCmakeVersion) {
      android.externalNativeBuild.cmake.version = lcpCmakeVersion
${cmakePolicyCompatibility}
    }
  }
  subproject.plugins.withId('com.android.library', configureCmake)
}
`;
    return config;
  });

module.exports = withShortWindowsCmakePaths;
