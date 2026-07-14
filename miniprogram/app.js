/**
 * 广场舞音频助手 - 微信小程序
 * 视频转MP3工具，专为中老年用户设计
 */
App({
  globalData: {
    userInfo: null,
    // 云开发环境ID（部署时修改）
    cloudEnv: 'cloud1-d7g8mmsbh71066e17'
  },

  onLaunch() {
    // 初始化云开发环境
    if (!wx.cloud) {
      console.error('请使用 2.2.3 或以上的基础库以使用云能力');
    } else {
      wx.cloud.init({
        env: this.globalData.cloudEnv,
        traceUser: true
      });
    }
  }
});
