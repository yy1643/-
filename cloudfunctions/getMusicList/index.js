/**
 * getMusicList 云函数
 * 功能：获取当前用户的转换历史记录列表
 * 按创建时间倒序排列，支持分页
 */
const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event, context) => {
  const { page = 1, pageSize = 20 } = event;

  try {
    // 获取当前用户 OPENID
    const wxContext = cloud.getWXContext();
    const openid = wxContext.OPENID;

    if (!openid) {
      return { success: false, error: '无法获取用户信息' };
    }

    // 查询数据库，按时间倒序
    const countRes = await db.collection('conversions')
      .where({ _openid: openid })
      .count();

    const total = countRes.total;

    const res = await db.collection('conversions')
      .where({ _openid: openid })
      .orderBy('createdAt', 'desc')
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .get();

    console.log(`查询到 ${res.data.length} 条记录，总计 ${total} 条`);

    return {
      success: true,
      data: res.data,
      total: total,
      page: page,
      pageSize: pageSize,
      hasMore: (page * pageSize) < total
    };

  } catch (err) {
    console.error('获取音乐列表失败:', err);
    return {
      success: false,
      error: err.message || '获取列表失败',
      data: []
    };
  }
};
