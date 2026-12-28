#!/usr/bin/env node
/**
 * 梦境档案馆 CloudBase 线上只读探测脚本。
 * 用法：node .trae/skills/dream-cloudbase-health/scripts/probe.mjs [--json]
 * 退出码：0 健康；1 存在异常或探测失败。
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import cloudbase from '@cloudbase/js-sdk';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(__dirname, '../../../..');
const FUNCTION_NAME = 'moderatePublish';
const jsonMode = process.argv.includes('--json');

function readEnvId() {
  const envFile = resolve(projectRoot, '.env');
  if (existsSync(envFile)) {
    const raw = readFileSync(envFile, 'utf8');
    const match = raw.match(/^\s*VITE_CLOUDBASE_ENV_ID\s*=\s*(.+?)\s*$/m);
    if (match) {
      return match[1].trim().replace(/^['"]|['"]$/g, '');
    }
  }
  return String(process.env.VITE_CLOUDBASE_ENV_ID || '').trim();
}

function checkLocalArtifacts() {
  const sourceDir = resolve(projectRoot, 'cloudfunctions', FUNCTION_NAME);
  const zipFile = resolve(projectRoot, 'cloudfunctions', `${FUNCTION_NAME}.zip`);
  const result = {
    sourceDir,
    zipFile,
    sourceExists: existsSync(sourceDir),
    zipExists: existsSync(zipFile),
    zipStale: null,
  };

  if (result.sourceExists && result.zipExists) {
    const sourceFiles = readdirSync(sourceDir).filter((name) => {
      try {
        return statSync(resolve(sourceDir, name)).isFile();
      } catch {
        return false;
      }
    });
    const latestSourceMtime = Math.max(
      ...sourceFiles.map((name) => statSync(resolve(sourceDir, name)).mtimeMs),
    );
    const zipMtime = statSync(zipFile).mtimeMs;
    result.latestSourceFileMtime = new Date(latestSourceMtime).toISOString();
    result.zipFileMtime = new Date(zipMtime).toISOString();
    result.zipStale = zipMtime < latestSourceMtime;
  }

  return result;
}

async function runProbe() {
  const report = {
    generatedAt: new Date().toISOString(),
    envId: readEnvId() || null,
    local: checkLocalArtifacts(),
    checks: {},
    issues: [],
    healthy: false,
  };

  if (!report.envId) {
    report.issues.push('未找到 VITE_CLOUDBASE_ENV_ID（检查 .env 或环境变量）');
    return report;
  }

  const app = cloudbase.init({ env: report.envId });
  const auth = app.auth({ persistence: 'local' });

  try {
    const loginRes = await auth.signInAnonymously();
    const user =
      loginRes?.data?.user || auth.currentUser || auth.hasLoginState?.()?.user || null;
    const uid = user?.uid || user?.sub || user?.id || '';
    report.checks.anonymousLogin = { ok: Boolean(uid), uid: uid || null };
    if (!uid) report.issues.push('匿名登录未返回 uid');
  } catch (error) {
    report.checks.anonymousLogin = { ok: false, error: String(error?.message || error) };
    report.issues.push(`匿名登录失败：${error?.message || error}`);
    return report;
  }

  const call = async (data) => {
    const res = await app.callFunction({ name: FUNCTION_NAME, data });
    return res?.result ?? null;
  };

  try {
    const postsRes = await call({ action: 'listPosts' });
    const posts = Array.isArray(postsRes?.posts) ? postsRes.posts : [];
    report.checks.listPosts = {
      ok: Boolean(postsRes?.ok),
      version: postsRes?.version || null,
      postCount: posts.length,
      message: postsRes?.message || null,
    };
    if (!postsRes?.ok) {
      const message = postsRes?.message || '未知错误';
      report.issues.push(
        message.includes('缺少发布信息')
          ? 'listPosts 失败：线上云函数版本过旧，未包含 action 路由，请上传最新 zip'
          : `listPosts 失败：${message}`,
      );
    } else if (!postsRes?.version) {
      report.issues.push('线上 moderatePublish 未返回版本号，可能仍是旧版，请上传最新 zip');
    }

    if (!postsRes?.ok) {
      report.checks.listComments = {
        ok: null,
        skipped: true,
        reason: 'listPosts 失败，未获取到帖子列表',
        failures: [],
        mismatches: [],
      };
    } else {
      const commentFailures = [];
      const commentMismatches = [];
      for (const post of posts) {
        if (!post?.id) continue;
        const commentRes = await call({ action: 'listComments', postId: post.id });
        if (!commentRes?.ok) {
          commentFailures.push({
            postId: post.id,
            title: post.title || '',
            message: commentRes?.message || '未知错误',
          });
          continue;
        }
        const actualCount = Array.isArray(commentRes.comments) ? commentRes.comments.length : 0;
        const declaredCount = Number(post.commentCount) || 0;
        if (actualCount !== declaredCount) {
          commentMismatches.push({
            postId: post.id,
            title: post.title || '',
            declaredCount,
            actualCount,
          });
        }
      }
      report.checks.listComments = {
        ok: commentFailures.length === 0,
        failures: commentFailures,
        mismatches: commentMismatches,
      };
      if (commentFailures.length) {
        report.issues.push(`listComments 失败 ${commentFailures.length} 条帖子，检查 comments 集合`);
      }
    }
  } catch (error) {
    report.checks.listPosts = { ok: false, error: String(error?.message || error) };
    report.issues.push(`listPosts 调用异常：${error?.message || error}`);
  }

  try {
    const noticeRes = await call({ action: 'getNotifications' });
    const degraded = typeof noticeRes?.degraded === 'boolean' ? noticeRes.degraded : null;
    report.checks.notifications = {
      ok: Boolean(noticeRes?.ok),
      degraded,
      unreadCount: Number(noticeRes?.unreadCount) || 0,
      message: noticeRes?.message || null,
    };
    if (!noticeRes?.ok) {
      const message = noticeRes?.message || '';
      report.issues.push(
        message.includes('缺少发布信息')
          ? 'getNotifications 失败：线上云函数版本过旧，未包含 action 路由，请上传最新 zip'
          : 'getNotifications 返回失败，线上可能是旧版云函数或 notifications 集合异常',
      );
    } else if (degraded === true) {
      report.issues.push('notifications 集合读写异常（已降级：点赞评论可用，但通知不可用）');
    } else if (degraded === null) {
      report.issues.push('getNotifications 未返回 degraded 标记，线上不是最新版云函数');
    }
  } catch (error) {
    report.checks.notifications = { ok: false, error: String(error?.message || error) };
    report.issues.push(`getNotifications 调用异常：${error?.message || error}`);
  }

  if (report.local.zipStale === true) {
    report.issues.push('本地 moderatePublish.zip 落后于源码，需要重新打包');
  }

  report.healthy = report.issues.length === 0;
  return report;
}

function printHuman(report) {
  console.log(`梦境档案馆 CloudBase 探测 ${report.generatedAt}`);
  console.log(`环境：${report.envId || '未配置'}`);
  console.log(
    `本地：zip ${report.local.zipExists ? '存在' : '缺失'}，源码更新于 ${report.local.latestSourceFileMtime || '未知'}，zip 更新于 ${report.local.zipFileMtime || '未知'}${report.local.zipStale === true ? '（已过期）' : ''}`,
  );

  const login = report.checks.anonymousLogin;
  if (login) {
    console.log(`匿名登录：${login.ok ? `成功（uid=${login.uid}）` : `失败 ${login.error || ''}`}`);
  }

  const posts = report.checks.listPosts;
  if (posts) {
    console.log(
      `listPosts：${posts.ok ? `成功，${posts.postCount} 条帖子，版本=${posts.version || '未知（旧版）'}` : `失败 ${posts.message || posts.error || ''}`}`,
    );
  }

  const comments = report.checks.listComments;
  if (comments) {
    if (comments.skipped) {
      console.log(`listComments：跳过（${comments.reason}）`);
    } else {
      console.log(
        `listComments：${comments.ok ? '全部可读' : `${comments.failures.length} 条帖子读取失败`}，计数不一致 ${comments.mismatches.length} 条`,
      );
    }
  }

  const notifications = report.checks.notifications;
  if (notifications) {
    console.log(
      `notifications：${notifications.ok ? `成功，degraded=${notifications.degraded}` : `失败 ${notifications.message || notifications.error || ''}`}`,
    );
  }

  console.log(report.healthy ? '结论：健康' : `结论：发现 ${report.issues.length} 个问题`);
  report.issues.forEach((issue, index) => console.log(`  ${index + 1}. ${issue}`));
}

try {
  const report = await runProbe();
  if (jsonMode) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    printHuman(report);
  }
  process.exit(report.healthy ? 0 : 1);
} catch (error) {
  console.error('PROBE_ERROR:', error?.message || error);
  process.exit(1);
}
