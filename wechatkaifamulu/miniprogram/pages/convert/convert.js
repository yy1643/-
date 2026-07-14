/**
 * 转换进度/结果页
 * 调用云函数将视频转为MP3
 * 显示转换状态，提供播放/保存/分享功能
 */
Page({
  data: {
    // 视频信息
    fileID: '',
    fileName: '',
    // 转换状态: converting / success / fail
    status: 'converting',
    statusText: '正在提取音乐...',
    // 结果信息
    mp3FileID: '',
    mp3TempPath: '',
    mp3FileName: '',
    // 播放状态
    isPlaying: false,
    audioContext: null
  },

  onLoad(options) {
    if (options.fileID) {
      this.setData({
        fileID: options.fileID,
        fileName: decodeURIComponent(options.fileName || '视频文件')
      });
      // 开始转换
      this._startConvert();
    } else {
      wx.showModal({
        title: '参数错误',
        content: '请重新选择视频',
        showCancel: false,
        success() {
          wx.navigateBack();
        }
      });
    }
  },

  onUnload() {
    // 页面卸载时停止播放
    if (this.data.audioContext) {
      this.data.audioContext.stop();
      this.data.audioContext.destroy();
    }
  },

  // 开始转换
  _startConvert() {
    const that = this;
    wx.showLoading({ title: '转换中...', mask: true });

    // 调用云函数进行转换
    wx.cloud.callFunction({
      name: 'videoToMp3',
      data: {
        fileID: that.data.fileID,
        fileName: that.data.fileName
      },
      success(res) {
        wx.hideLoading();
        console.log('转换结果:', res);

        if (res.result && res.result.success) {
          that.setData({
            status: 'success',
            statusText: '🎉 转换完成，可以保存啦',
            mp3FileID: res.result.mp3FileID,
            mp3FileName: res.result.mp3FileName
          });
        } else {
          that.setData({
            status: 'fail',
            statusText: '视频转换失败，请重新选择'
          });
          wx.showModal({
            title: '转换失败',
            content: res.result && res.result.error ? res.result.error : '视频转换失败，请重新选择',
            showCancel: false
          });
        }
      },
      fail(err) {
        wx.hideLoading();
        console.error('转换失败:', err);
        that.setData({
          status: 'fail',
          statusText: '转换失败，请检查网络后重试'
        });
        wx.showModal({
          title: '转换失败',
          content: '请检查网络后重试',
          showCancel: false
        });
      }
    });
  },

  // 播放音乐
  onPlayMusic() {
    const that = this;
    
    if (this.data.isPlaying && this.data.audioContext) {
      // 暂停
      this.data.audioContext.pause();
      this.setData({ isPlaying: false });
      return;
    }

    // 下载MP3到临时路径
    wx.cloud.downloadFile({
      fileID: this.data.mp3FileID,
      success(res) {
        const tempPath = res.tempFilePath;
        that.setData({ mp3TempPath: tempPath });

        // 创建音频实例
        const audioCtx = wx.createInnerAudioContext();
        audioCtx.src = tempPath;
        audioCtx.autoplay = true;

        audioCtx.onPlay(() => {
          that.setData({ isPlaying: true });
        });

        audioCtx.onPause(() => {
          that.setData({ isPlaying: false });
        });

        audioCtx.onEnded(() => {
          that.setData({ isPlaying: false });
        });

        audioCtx.onError(() => {
          wx.showToast({ title: '播放失败', icon: 'none' });
          that.setData({ isPlaying: false });
        });

        that.setData({ audioContext: audioCtx });
      },
      fail(err) {
        console.error('下载MP3失败:', err);
        wx.showToast({
          title: '下载失败',
          icon: 'none'
        });
      }
    });
  },

  // 保存到手机（真机兼容版）
  onSaveToPhone() {
    const fileId = this.data.mp3FileID;
    if (!fileId) {
      wx.showToast({ title: '未找到音频文件', icon: 'none' });
      return;
    }

    wx.showLoading({ title: '正在准备下载...', mask: true });

    wx.cloud.downloadFile({
      fileID: fileId,
      success: res => {
        const tempFilePath = res.tempFilePath;
        
        wx.openDocument({
          filePath: tempFilePath,
          fileType: 'mp3',
          showMenu: true, // 开启此项后，用户在打开的页面右上角点击“...”即可直接保存或发送
          success: () => {
            wx.hideLoading();
            wx.showToast({ title: '请点击右上角三个点保存', icon: 'none', duration: 3000 });
          },
          fail: err => {
            wx.hideLoading();
            console.error('打开文件失败', err);
            this.copyDownloadUrl(fileId);
          }
        });
      },
      fail: err => {
        wx.hideLoading();
        console.error('下载失败', err);
        wx.showToast({ title: '下载失败，请重试', icon: 'none' });
      }
    });
  },

  // 分享给朋友（双保险真机修复版）
  onShare() {
    const fileId = this.data.mp3FileID;
    let fileName = this.data.mp3FileName || '广场舞音频提取.mp3';
    // 过滤可能导致路径解析失败的特殊字符
    fileName = fileName.replace(/[/\\?%*:|"<>]/g, '_'); 

    if (!fileId) {
      wx.showToast({ title: '请先完成转换', icon: 'none' });
      return;
    }

    wx.showLoading({ title: '正在打包文件...', mask: true });

    // 1. 下载临时文件
    wx.cloud.downloadFile({
      fileID: fileId,
      success: res => {
        const tempFilePath = res.tempFilePath;
        const fs = wx.getFileSystemManager();
        
        // 2. 转换到合规的用户沙箱路径
        const targetPath = `${wx.env.USER_DATA_PATH}/${Date.now()}_${fileName}`;
        
        fs.copyFile({
          srcPath: tempFilePath,
          destPath: targetPath,
          success: () => {
            wx.hideLoading();
            
            // 3. 调用微信原生文件转发
            wx.shareFileMessage({
              filePath: targetPath,
              fileName: fileName,
              success: () => {
                wx.showToast({ title: '分享成功' });
                setTimeout(() => { fs.unlink({ filePath: targetPath }); }, 2000); // 延时清理缓存
              },
              fail: err => {
                console.error('微信原生转发文件失败:', err);
                wx.hideLoading();
                
                // 终极兜底方案：自动换取 HTTP 链接并复制
                wx.showModal({
                  title: '提示',
                  content: '直接分享文件受限，已自动复制该音乐的浏览器下载链接，您可以直接粘贴发送给朋友！',
                  confirmText: '去发送',
                  showCancel: false,
                  success: () => {
                    this.copyDownloadUrl(fileId);
                  }
                });
              }
            });
          },
          fail: err => {
            wx.hideLoading();
            console.error('文件系统拷贝失败:', err);
            this.copyDownloadUrl(fileId);
          }
        });
      },
      fail: err => {
        wx.hideLoading();
        console.error('下载文件准备分享失败:', err);
        this.copyDownloadUrl(fileId);
      }
    });
  },

  // 新增辅助方法：复制下载链接（防备有些老手机打不开文档）
  copyDownloadUrl(fileId) {
    wx.showLoading({ title: '生成下载链接...' });
    wx.cloud.getTempFileURL({
      fileList: [fileId],
      success: res => {
        wx.hideLoading();
        const url = res.fileList[0].tempFileURL;
        wx.setClipboardData({
          data: url,
          success: () => {
            wx.showModal({
              title: '链接已复制',
              content: '已将 MP3 下载地址复制到剪贴板，您可以去浏览器粘贴并直接下载！',
              showCancel: false
            });
          }
        });
      },
      fail: err => {
        wx.hideLoading();
        wx.showToast({ title: '获取链接失败', icon: 'none' });
      }
    });
  },

  // 返回首页
  onGoHome() {
    wx.navigateBack({
      delta: 2  // 回到首页（上传页+首页）
    });
  },

  // 重试转换
  onRetry() {
    this.setData({
      status: 'converting',
      statusText: '正在提取音乐...',
      mp3FileID: '',
      mp3TempPath: '',
      mp3FileName: ''
    });
    this._startConvert();
  }
});