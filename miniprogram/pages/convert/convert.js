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

  // 保存到手机 — 真机兼容方案
  // ⚠️ 坑：wx.saveFileToDisk 在真机经常失败
  // ✅ 改用 wx.openDocument + showMenu 让用户手动保存
  onSaveToPhone() {
    const that = this;
    wx.showLoading({ title: '准备中...', mask: true });

    // 先下载到临时路径
    wx.cloud.downloadFile({
      fileID: this.data.mp3FileID,
      success(res) {
        wx.hideLoading();
        const tempPath = res.tempFilePath;

        // 使用 openDocument 打开文件，右上角有「转发/保存」菜单
        wx.openDocument({
          filePath: tempPath,
          fileType: 'mp3',
          showMenu: true,
          success() {
            wx.showToast({
              title: '✅ 文件已打开，点击右上角「保存」',
              icon: 'none',
              duration: 3000
            });
          },
          fail(err) {
            console.error('openDocument失败:', err);
            // 兜底：引导用户用分享功能
            wx.showModal({
              title: '保存提示',
              content: '点击「分享给朋友」发送到「文件传输助手」，即可保存到手机',
              confirmText: '知道了',
              showCancel: false
            });
          }
        });
      },
      fail(err) {
        wx.hideLoading();
        console.error('下载失败:', err);
        wx.showToast({
          title: '下载失败，请重试',
          icon: 'none'
        });
      }
    });
  },

  // 分享给朋友 — 真机兼容方案
  // ⚠️ 坑：wx.shareFileMessage 不认识 cloud:// 路径，也不认识 wxfile:// 临时路径
  // ✅ 先用 downloadFile 下载，再用 copyFile 转移到 USER_DATA_PATH 沙箱，再分享
  onShare() {
    if (!this.data.mp3FileID) {
      wx.showToast({ title: '请先完成转换', icon: 'none' });
      return;
    }

    const that = this;
    wx.showLoading({ title: '准备分享...', mask: true });

    // 步骤1: 从云存储下载
    wx.cloud.downloadFile({
      fileID: this.data.mp3FileID,
      success(res) {
        const tempPath = res.tempFilePath;
        const fs = wx.getFileSystemManager();

        // 步骤2: 复制到 USER_DATA_PATH 沙箱（shareFileMessage 要求的合法路径）
        const savedPath = wx.env.USER_DATA_PATH + '/' + (that.data.mp3FileName || 'music.mp3');
        
        fs.copyFile({
          srcPath: tempPath,
          destPath: savedPath,
          success() {
            wx.hideLoading();
            
            // 步骤3: 用合法路径分享
            wx.shareFileMessage({
              filePath: savedPath,
              success() {
                console.log('分享成功');
              },
              fail(err) {
                console.error('分享失败:', err);
                // 兜底方案：提示用户手动操作
                wx.showModal({
                  title: '分享提示',
                  content: '可通过「文件传输助手」发送给自己保存',
                  confirmText: '知道了',
                  showCancel: false
                });
              }
            });
          },
          fail(err) {
            wx.hideLoading();
            console.error('copyFile失败:', err);
            // 兜底方案：用 cloud:// 路径再试一次（部分新版微信支持）
            wx.shareFileMessage({
              filePath: that.data.mp3FileID,
              success() {
                console.log('分享成功(cloud路径)');
              },
              fail(err2) {
                console.error('分享失败(cloud路径):', err2);
                wx.showModal({
                  title: '分享失败',
                  content: '请稍后重试，或使用「保存到手机」功能',
                  showCancel: false
                });
              }
            });
          }
        });
      },
      fail(err) {
        wx.hideLoading();
        console.error('下载失败:', err);
        wx.showToast({
          title: '下载失败，请重试',
          icon: 'none'
        });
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
