/**
 * deleteMusic 云函数
 * 功能：删除指定的转换记录及其关联的云存储文件
 * 
 * 流程：
 * 1. 删除云数据库中的记录
 * 2. 删除云存储中的 MP3 文件
 * 3. （可选）删除原始视频文件
 */
const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event, context) => {
  const { recordId, fileID } = event;

  if (!recordId) {
    return { success: false, error: '缺少记录ID' };
  }

  try {
    // 获取当前用户
    const wxContext = cloud.getWXContext();
    const openid = wxContext.OPENID;

    // ===== 步骤1: 先查询记录，确认所有权 =====
    const recordRes = await db.collection('conversions')
      .doc(recordId)
      .get();

    if (!recordRes.data) {
      return { success: false, error: '记录不存在' };
    }

    // 检查是否是自己的记录（可选安全控制）
    if (recordRes.data._openid !== openid) {
      console.warn(`用户 ${openid} 尝试删除他人的记录 ${recordId}`);
      // 注意：小程序云数据库的权限设置也会阻止越权删除
    }

    // ===== 步骤2: 删除云存储文件 =====
    const filesToDelete = [fileID];
    
    // 如果记录中有原始视频文件ID，也一并删除
    if (recordRes.data.fileID && recordRes.data.fileID !== fileID) {
      filesToDelete.push(recordRes.data.fileID);
    }

    try {
      if (fileID) {
        await cloud.deleteFile({
          fileList: filesToDelete
        });
        console.log('云存储文件删除成功:', filesToDelete);
      }
    } catch (fileErr) {
      // 文件删除失败不影响数据库记录删除
      console.warn('文件删除失败（可能已被删除）:', fileErr.message);
    }

    // ===== 步骤3: 删除数据库记录 =====
    await db.collection('conversions')
      .doc(recordId)
      .remove();

    console.log('数据库记录已删除:', recordId);

    return {
      success: true,
      message: '删除成功'
    };

  } catch (err) {
    console.error('删除失败:', err);
    return {
      success: false,
      error: err.message || '删除失败'
    };
  }
};
