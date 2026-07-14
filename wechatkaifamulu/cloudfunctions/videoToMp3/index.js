/**
 * videoToMp3 云函数
 * 功能：将视频转换为MP3音频
 * * 流程：
 * 1. 从云存储下载视频文件
 * 2. 调用 FFmpeg 提取音频轨
 * 3. 生成 MP3 文件
 * 4. 上传 MP3 到云存储
 * 5. 记录转换信息到云数据库
 * 6. 返回 MP3 下载链接
 * * 默认参数：
 * - 格式: MP3
 * - 采样率: 44100Hz
 * - 码率: 128kbps
 * - 声道: 双声道
 */

const cloud = require('wx-server-sdk');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

// 🌟 核心修复：引入 ffmpeg-installer 并自动获取其在云端安装后的可执行文件路径
const ffmpegPath = require('@ffmpeg-installer/ffmpeg').path;

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event, context) => {
  console.log('接收参数:', event);

  const { fileID, fileName } = event;

  if (!fileID) {
    return { success: false, error: '缺少文件ID' };
  }

  // 临时文件路径
  const tmpDir = '/tmp';
  const videoExt = path.extname(fileName || 'video.mp4') || '.mp4';
  const videoPath = path.join(tmpDir, `input_${Date.now()}${videoExt}`);
  const mp3Name = (fileName || '广场舞音乐')
    .replace(/\.[^/.]+$/, '')  // 去掉原扩展名
    .replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]/g, '_') // 过滤特殊字符
    .substring(0, 50); // 限制长度
  const mp3FileName = `${mp3Name}_${formatDate()}.mp3`;
  const mp3Path = path.join(tmpDir, mp3FileName);

  try {
    // ===== 步骤1: 从云存储下载视频 =====
    console.log('正在下载视频...');
    const downloadRes = await cloud.downloadFile({
      fileID: fileID,
      tempFilePath: videoPath
    });
    console.log('视频下载完成:', downloadRes.fileContent ? 'Buffer内容' : '文件');

    // 如果返回的是 Buffer，写入文件
    if (downloadRes.fileContent) {
      fs.writeFileSync(videoPath, downloadRes.fileContent);
    }

    // 检查文件是否真的存在
    if (!fs.existsSync(videoPath)) {
      throw new Error('视频文件下载失败，文件不存在');
    }

    const videoStat = fs.statSync(videoPath);
    console.log(`视频大小: ${videoStat.size} bytes`);

    // ===== 步骤2: 调用 FFmpeg 提取音频 =====
    console.log('正在调用FFmpeg转换...');
    
    // FFmpeg 命令：提取音频为MP3
    // -vn: 不处理视频流
    // -acodec mp3: 使用MP3音频编码
    // -ar 44100: 采样率44100Hz
    // -ab 128k: 音频码率128kbps
    // -ac 2: 双声道
    // 🌟 核心修复：将写死的 'ffmpeg' 替换为动态获取的 ffmpegPath 绝对路径
    const ffmpegCmd = [
      `"${ffmpegPath}"`, // 使用双引号包裹路径防止含有空格
      '-i', videoPath,
      '-vn',
      '-acodec', 'mp3',
      '-ar', '44100',
      '-ab', '128k',
      '-ac', '2',
      '-y',  // 覆盖已存在的文件
      mp3Path
    ].join(' ');

    console.log('执行命令:', ffmpegCmd);
    
    // 执行 FFmpeg
    execSync(ffmpegCmd, { 
      timeout: 300000, // 5分钟超时
      stdio: ['ignore', 'pipe', 'pipe'] 
    });

    // 检查 MP3 是否生成成功
    if (!fs.existsSync(mp3Path)) {
      throw new Error('MP3文件生成失败');
    }

    const mp3Stat = fs.statSync(mp3Path);
    console.log(`MP3生成成功，大小: ${mp3Stat.size} bytes`);

    // 如果MP3太小（< 1KB），可能是转换失败
    if (mp3Stat.size < 1024) {
      throw new Error('转换结果异常，MP3文件过小');
    }

    // ===== 步骤3: 上传 MP3 到云存储 =====
    console.log('正在上传MP3到云存储...');
    const cloudPath = `mp3/${Date.now()}_${mp3FileName}`;
    
    const uploadRes = await cloud.uploadFile({
      cloudPath: cloudPath,
      fileContent: fs.readFileSync(mp3Path)
    });
    
    const mp3FileID = uploadRes.fileID;
    console.log('MP3上传成功，fileID:', mp3FileID);

    // ===== 步骤4: 记录到云数据库 =====
    const record = {
      fileID: fileID,           // 原始视频文件ID
      mp3FileID: mp3FileID,     // MP3文件ID
      fileName: mp3FileName,    // 文件名
      videoName: fileName || '未知视频', // 原始视频名
      fileSize: mp3Stat.size,   // MP3文件大小
      createdAt: db.serverDate(), // 创建时间
      updatedAt: db.serverDate()
    };

    const dbRes = await db.collection('conversions').add({
      data: record
    });
    console.log('数据库记录已创建，ID:', dbRes._id);

    // ===== 清理临时文件 =====
    try {
      fs.unlinkSync(videoPath);
      fs.unlinkSync(mp3Path);
    } catch (e) {
      console.warn('清理临时文件失败:', e.message);
    }

    // ===== 返回结果 =====
    return {
      success: true,
      mp3FileID: mp3FileID,
      mp3FileName: mp3FileName,
      recordId: dbRes._id,
      fileSize: mp3Stat.size
    };

  } catch (err) {
    console.error('转换失败:', err);

    // 清理临时文件
    try {
      if (fs.existsSync(videoPath)) fs.unlinkSync(videoPath);
      if (fs.existsSync(mp3Path)) fs.unlinkSync(mp3Path);
    } catch (e) {
      console.warn('清理临时文件失败:', e.message);
    }

    return {
      success: false,
      error: err.message || '转换失败'
    };
  }
};

/**
 * 生成日期字符串 yyyyMMdd
 */
function formatDate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}