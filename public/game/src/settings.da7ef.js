window._CCSettings = {
  platform: 'web-mobile',
  groupList: ['default', 'ui', 'player', 'enemy'],
  collisionMatrix: [
    [false],
    [false, false],
    [false, false, false, true],
    [false, false, true, false]
  ],
  hasResourcesBundle: false,
  hasStartSceneBundle: false,
  remoteBundles: [],
  // 活动子包（盐场、蟠桃等）在运行期才按需加载，必须声明为子包并给出远端服务器，
  // 否则引擎会当成"本地已打包"，永远不会去 CDN 拉取，表现为进不去战斗。
  subpackages: ['game', 'miniGameScripts', 'TEST_REMOTE_MODULE'],
  server: 'https://xxz-xyzw-res.hortorgames.com',
  launchScene: 'db://assets/launcher/scenes/Launcher.fire',
  orientation: 'portrait',
  jsList: ['assets/launcher/common/libs/platform/hortor/HSDK.turnpass.min.b480c.js'],
  bundleVers: {
    internal: '',
  }
}
