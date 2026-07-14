/**
 * 我的音乐页
 * 历史转换记录列表，支持播放、删除、分享
 */
Page({
  data: {
    musicList: [],
    isEmpty: false,
    isLoading: true,
    // 播放状态
    currentPlayId: null,
    isPlaying: false,
    audioContexts: {}
  },

  onShow() {
    this._loadMusicList();
  },

  onUnload() {
    // 页面卸载时停止所有播放
    Object.values(this.data.audioContexts).forEach(ctx => {
      if (ctx) {
        ctx.stop();
        ctx.destroy();
      }
    });
  },

  // 加载音乐列表
  _loadMusicList() {
    const that = this;
    that.setData({ isLoading: true });

    wx.cloud.callFunction({
      name: 'getMusicList',
      data: {},
      success(res) {
        that.setData({ isLoading: false });
        if (res.result && res.result.success) {
          const list = res.result.data || [];
          that.setData({
            musicList: list,
            isEmpty: list.length === 0
          });
        } else {
          that.setData({
            musicList: [],
            isEmpty: true
          });
          wx.showToast({
            title: '加载失败',
            icon: 'none'
          });
        }
      },
      fail(err) {
        that.setData({
          isLoading: false,
          isEmpty: true
        });
        console.error('获取音乐列表失败:', err);
        wx.showToast({
          title: '加载失败，请重试',
          icon: 'none'
        });
      }
    });
  },

  // 播放/暂停
  onPlay(e) {
    const that = this;
    const id = e.currentTarget.dataset.id;
    const fileID = e.currentTarget.dataset.fileid;
    const index = e.currentTarget.dataset.index;

    // 如果正在播放其他，先停止
    if (that.data.currentPlayId && that.data.currentPlayId !== id) {
      const oldCtx = that.data.audioContexts[that.data.currentPlayId];
      if (oldCtx) {
        oldCtx.stop();
        oldCtx.destroy();
      }
      const newAudioContexts = that.data.audioContexts;
      delete newAudioContexts[that.data.currentPlayId];
      that.setData({
        currentPlayId: null,
        isPlaying: false,
        audioContexts: newAudioContexts
      });

      // 重置其他项的播放状态
      const list = that.data.musicList.map(item => {
        item.isPlaying = false;
        return item;
      });
      that.setData({ musicList: list });
    }

    // 如果点击的是同一个且正在播放，暂停
    if (that.data.currentPlayId === id && that.data.isPlaying) {
      const ctx = that.data.audioContexts[id];
      if (ctx) {
        ctx.pause();
      }
      that.setData({ isPlaying: false });
      const list = that.data.musicList;
      if (list[index]) {
        list[index].isPlaying = false;
      }
      that.setData({ musicList: list });
      return;
    }

    // 下载并播放
    wx.cloud.downloadFile({
      fileID: fileID,
      success(res) {
        const tempPath = res.tempFilePath;
        const audioCtx = wx.createInnerAudioContext();
        audioCtx.src = tempPath;
        audioCtx.autoplay = true;

        audioCtx.onPlay(() => {
          const list = that.data.musicList;
          if (list[index]) {
            list[index].isPlaying = true;
          }
          that.setData({
            isPlaying: true,
            currentPlayId: id,
            musicList: list
          });
        });

        audioCtx.onPause(() => {
          const list = that.data.musicList;
          if (list[index]) {
            list[index].isPlaying = false;
          }
          that.setData({
            isPlaying: false,
            musicList: list
          });
        });

        audioCtx.onEnded(() => {
          const list = that.data.musicList;
          if (list[index]) {
            list[index].isPlaying = false;
          }
          const ctxs = that.data.audioContexts;
          delete ctxs[id];
          that.setData({
            isPlaying: false,
            currentPlayId: null,
            musicList: list,
            audioContexts: ctxs
          });
          audioCtx.destroy();
        });

        audioCtx.onError(() => {
          wx.showToast({ title: '播放失败', icon: 'none' });
          const list = that.data.musicList;
          if (list[index]) {
            list[index].isPlaying = false;
          }
          that.setData({
            isPlaying: false,
            musicList: list
          });
        });

        const ctxs = that.data.audioContexts;
        ctxs[id] = audioCtx;
        that.setData({ audioContexts: ctxs });
      },
      fail(err) {
        console.error('下载失败:', err);
        wx.showToast({ title: '加载失败', icon: 'none' });
      }
    });
  },

  // 删除记录
  onDelete(e) {
    const that = this;
    const id = e.currentTarget.dataset.id;
    const fileID = e.currentTarget.dataset.fileid;

    wx.showModal({
      title: '确认删除',
      content: '将删除该音乐记录及文件，确定吗？',
      success(res) {
        if (res.confirm) {
          wx.showLoading({ title: '删除中...', mask: true });

          wx.cloud.callFunction({
            name: 'deleteMusic',
            data: {
              recordId: id,
              fileID: fileID
            },
            success(res) {
              wx.hideLoading();
              if (res.result && res.result.success) {
                wx.showToast({ title: '已删除', icon: 'success' });
                that._loadMusicList();
              } else {
                wx.showToast({ title: '删除失败', icon: 'none' });
              }
            },
            fail(err) {
              wx.hideLoading();
              console.error('删除失败:', err);
              wx.showToast({ title: '删除失败', icon: 'none' });
            }
          });
        }
      }
    });
  },

  // 分享
  onShare(e) {
    const fileID = e.currentTarget.dataset.fileid;
    if (!fileID) return;

    wx.shareFileMessage({
      filePath: fileID,
      success() {
        console.log('分享成功');
      },
      fail(err) {
        console.error('分享失败:', err);
        wx.showToast({ title: '分享失败', icon: 'none' });
      }
    });
  },

  // 刷新列表
  onRefresh() {
    this._loadMusicList();
  },

  // 格式化日期
  _formatDate(dateStr) {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    const h = String(date.getHours()).padStart(2, '0');
    const min = String(date.getMinutes()).padStart(2, '0');
    return `${y}/${m}/${d} ${h}:${min}`;
  }
});
