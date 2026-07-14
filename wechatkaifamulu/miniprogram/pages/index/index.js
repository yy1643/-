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
  },

  /**
   * 🌟 开启“发送给朋友”分享功能
   */
  onShareAppMessage() {
    return {
      title: '广场舞音频助手 - 视频一键变音乐，提取舞曲超简单！', // 分享卡片的标题
      path: '/pages/index/index', // 用户点击分享卡片后打开的页面（通常为首页）
      imageUrl: '' // 分享卡片配图（留空则默认截取当前屏幕）
    };
  },

  /**
   * 🌟 开启“分享到朋友圈”功能
   */
  onShareTimeline() {
    return {
      title: '广场舞音频助手 - 视频一键提取MP3舞曲！', // 朋友圈分享文案
      query: '', // 带上的参数
      imageUrl: '' // 分享图标
    };
  }
});