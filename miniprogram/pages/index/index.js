/**
 * 首页 - 广场舞音频助手
 * 核心入口：选择视频 / 我的音乐
 */
Page({
  data: {
    // 欢迎提示
    slogan: '视频变音乐，一键提取舞曲'
  },

  onLoad() {
    // 检查云开发环境
    if (!wx.cloud) {
      wx.showToast({
        title: '请更新微信基础库',
        icon: 'none',
        duration: 3000
      });
    }
  },

  // 右上角分享给朋友
  onShareAppMessage() {
    return {
      title: '广场舞音频助手 - 视频一键变音乐',
      path: '/pages/index/index'
    };
  },

  // 右上角分享到朋友圈
  onShareTimeline() {
    return {
      title: '广场舞音频助手 - 视频一键变音乐'
    };
  },

  // 选择视频按钮 - 跳转到上传页
  onSelectVideo() {
    wx.navigateTo({
      url: '/pages/upload/upload'
    });
  },

  // 我的音乐按钮 - 跳转到音乐列表
  onMyMusic() {
    wx.navigateTo({
      url: '/pages/mymusic/mymusic'
    });
  }
});
