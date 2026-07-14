/**
 * 选择/上传视频页
 * 调用微信文件管理能力，让用户选择视频
 * 支持：手机相册、微信文件、手机文件管理器
 */
Page({
  data: {
    // 视频信息
    videoInfo: null,
    videoPath: '',
    videoSize: 0,
    videoName: '',
    // UI 状态
    showVideoInfo: false,
    isUploading: false,
    uploadProgress: 0
  },

  // 选择视频
  onChooseVideo() {
    const that = this;
    wx.chooseMedia({
      count: 1,
      mediaType: ['video'],
      sourceType: ['album', 'camera'],
      maxDuration: 600, // 最长10分钟
      camera: 'back',
      success(res) {
        const tempFile = res.tempFiles[0];
        const tempFilePath = tempFile.tempFilePath;
        const fileSize = tempFile.size;
        const duration = tempFile.duration || 0;

        // 检查文件大小（限制200MB）
        const MAX_SIZE = 200 * 1024 * 1024; // 200MB
        if (fileSize > MAX_SIZE) {
          wx.showModal({
            title: '视频过大',
            content: '请选择小于200MB的视频',
            showCancel: false
          });
          return;
        }

        // 提取文件名
        const fileName = that._getFileName(tempFilePath);
        
        that.setData({
          videoInfo: tempFile,
          videoPath: tempFilePath,
          videoSize: fileSize,
          videoName: fileName,
          showVideoInfo: true
        });
      },
      fail(err) {
        console.error('选择视频失败:', err);
        if (err.errMsg && err.errMsg.indexOf('cancel') === -1) {
          wx.showToast({
            title: '选择失败，请重试',
            icon: 'none'
          });
        }
      }
    });
  },

  // 从微信文件选择
  onChooseFromFile() {
    const that = this;
    wx.chooseMessageFile({
      count: 1,
      type: 'video',
      success(res) {
        const file = res.tempFiles[0];
        const filePath = file.path;
        const fileSize = file.size;

        // 检查文件大小
        const MAX_SIZE = 200 * 1024 * 1024;
        if (fileSize > MAX_SIZE) {
          wx.showModal({
            title: '视频过大',
            content: '请选择小于200MB的视频',
            showCancel: false
          });
          return;
        }

        const fileName = file.name || that._getFileName(filePath);

        that.setData({
          videoInfo: file,
          videoPath: filePath,
          videoSize: fileSize,
          videoName: fileName,
          showVideoInfo: true
        });
      },
      fail(err) {
        console.error('选择文件失败:', err);
      }
    });
  },

  // 上传视频
  onUploadVideo() {
    if (!this.data.videoPath) {
      wx.showToast({
        title: '请先选择视频',
        icon: 'none'
      });
      return;
    }

    const that = this;
    that.setData({ isUploading: true });

    wx.showLoading({
      title: '正在上传...',
      mask: true
    });

    // 上传视频文件到云存储
    const cloudPath = `videos/${Date.now()}_${that.data.videoName}`;
    wx.cloud.uploadFile({
      cloudPath: cloudPath,
      filePath: that.data.videoPath,
      success(res) {
        wx.hideLoading();
        const fileID = res.fileID;
        
        // 跳转到转换页
        wx.navigateTo({
          url: `/pages/convert/convert?fileID=${fileID}&fileName=${encodeURIComponent(that.data.videoName)}`
        });
      },
      fail(err) {
        wx.hideLoading();
        that.setData({ isUploading: false });
        console.error('上传失败:', err);
        wx.showModal({
          title: '上传失败',
          content: '请检查网络后重试',
          showCancel: false
        });
      }
    });
  },

  // 重新选择
  onReset() {
    this.setData({
      videoInfo: null,
      videoPath: '',
      videoSize: 0,
      videoName: '',
      showVideoInfo: false
    });
  },

  // 格式化文件大小
  _formatSize(bytes) {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return (bytes / Math.pow(k, i)).toFixed(1) + ' ' + sizes[i];
  },

  // 从路径提取文件名
  _getFileName(filePath) {
    const parts = filePath.split('/');
    return parts[parts.length - 1] || 'video_' + Date.now() + '.mp4';
  },

  // 格式化时长
  _formatDuration(seconds) {
    if (!seconds) return '未知';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return m + '分' + s + '秒';
  }
});
