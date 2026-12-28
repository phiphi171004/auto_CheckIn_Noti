import crypto from 'crypto';

const IGNORE_CODES = new Set(['SHOPEE', 'LAZADA', 'TIKTOK', 'SHOPEEVIP', 'HTTPS', 'HTTP', 'UPDATE', 'VOUCHER']);

function stripHtml(html = '') {
  return html
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/p>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractVouchersFromHtml(html = '') {
  const found = [];
  const seen = new Set();

  for (const match of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const attrs = match[1];
    if (!/is-shortcode\s*=\s*["']true["']/i.test(attrs)) continue;
    const code = stripHtml(match[2]).replace(/\s+/g, '');
    if (!code || seen.has(code)) continue;
    const hrefMatch = attrs.match(/href\s*=\s*["']([^"']+)["']/i);
    seen.add(code);
    found.push({
      code,
      link: hrefMatch ? hrefMatch[1].replace(/&amp;/g, '&') : null
    });
  }

  if (found.length === 0) {
    const text = stripHtml(html);
    for (const m of text.matchAll(/\b[A-Z]{3,}[A-Z0-9]{4,16}\b/g)) {
      const code = m[0];
      if (IGNORE_CODES.has(code) || seen.has(code)) continue;
      seen.add(code);
      found.push({ code, link: null });
    }
  }

  return {
    codes: found,
    summary: stripHtml(html).slice(0, 180)
  };
}

function vnDateKey(input) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(input));
}

class PiggiAPI {
  constructor(phoneNumber, password, deviceId, firebaseToken = null) {
    this.phoneNumber = phoneNumber;
    this.password = password;
    this.deviceId = deviceId;
    this.token = null;
    this.baseURL = 'https://api.piggi.vn';
    this.miniAppBaseURL = 'https://mini-apps.piggi.vn';
    
    // Firebase App Check token (can be passed or use default)
    this.firebaseToken = firebaseToken || 'eyJraWQiOiJrMnhhbUEiLCJ0eXAiOiJKV1QiLCJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxOjUxODY1MjAzNjUyODppb3M6MDNlMjk0ODZhZjZlM2Y2NTdmYzI3NSIsImF1ZCI6WyJwcm9qZWN0cy81MTg2NTIwMzY1MjgiLCJwcm9qZWN0cy9ub3RpLTYwNzFkIl0sInByb3ZpZGVyIjoiZGVidWciLCJpc3MiOiJodHRwczovL2ZpcmViYXNlYXBwY2hlY2suZ29vZ2xlYXBpcy5jb20vNTE4NjUyMDM2NTI4IiwiZXhwIjoxNzg3MTI0MjE1LCJpYXQiOjE3ODcxMjA2MTUsImp0aSI6IlV2cWNsUXo0dGR3aDExVmdrdW5BaXZMbDR5WGxaNk96cndmUzQ4YTNHbzgifQ.EQQrJ2b7QF0O49TYIMpwVA2hB7lFjXaQcyboIKA3jXZMjgF9Idt7x4hZgGRRa6vG3-Z57XEoGYpIeznjPhpbYlTaklJ5vlYIEpHXy0pz6-JZcH_5vqCeyUSu2K7eWRDhz5j4pSXc3XuuVfqmRdyzuWg2wak09AqYX6GiSvEb2gc6utW31jG8ZB6xr89vXbw15wB_N0h_J_NSg5KJXXWOnpNH7iifB37ksXp3waGUfh_GWeVV6RRTov2F3Ln1Btop5lNxrC2J7h1k5pORUgxypdiRJUBLil--G4f1S_fKwHs_COQuuXXpol5HGCgtbAuhKnt8j3fa8P5Lhw1dlSMAhMnU5R7gxEsjUtPO3PiRA_4k8PC4KhScPh37bRkI9a3AoiWpSUW2RjsLdMYr8ZZ1u8qRCZazGOpI-tHXWmqBDluuB3CEivxJwpZefjmewXv-IVD5PoqrlGpEJpoGQROGttVb_pnjoCYVhhSYUHN-iBgG20PiGGi26IVa8DPyzJN6';
  }

  // Generate x-vfy hash (cần reverse engineer logic chính xác)
  generateVfy(body, txid) {
    // Đây là placeholder - cần phân tích logic thực tế từ app
    const data = JSON.stringify(body) + txid + this.deviceId;
    return crypto.createHash('sha256').update(data).digest('hex');
  }

  // Common headers for API requests
  getHeaders(includeAuth = false, isCheckIn = false, isGoogleLogin = false) {
    const txid = Date.now();
    const headers = {
      'accept': 'application/json, text/plain, */*',
      'user-agent': 'noti.piggi.vn/4.2.2 (3)',
      'x-device-id': this.deviceId,
      'x-cloudflare-ia': this.firebaseToken,
      'x-color-scheme': 'light',
      'x-txid': txid.toString(),
      'content-type': 'application/json',
      'cookie': `_did=${this.deviceId}`
    };

    // Add iOS-specific headers for Google Login to pass INVALID_PLATFORM check
    if (isGoogleLogin) {
      headers['x-system-version'] = '18.7.2';
      headers['x-device-name'] = 'iPhone';
      headers['x-device-model'] = 'iPhone 12 Pro';
      headers['x-os'] = 'ios';
      headers['accept-language'] = 'vi-VN,vi;q=0.9';
      headers['accept-encoding'] = 'gzip, deflate, br';
    }

    if (isCheckIn) {
      headers['target-apps'] = 'noti';
      headers['app-version'] = '4.2.2 (3)';
    }

    if (includeAuth && this.token) {
      headers['authorization'] = `Bearer ${this.token}`;
    }

    return headers;
  }

  // GraphQL headers
  getGraphQLHeaders() {
    const headers = this.getHeaders(true);
    headers['accept'] = 'application/graphql-response+json,application/json;q=0.9';
    return headers;
  }

  // Login to get token
  async login() {
    try {
      const body = {
        phoneNumber: this.phoneNumber,
        password: this.password,
        deviceId: this.deviceId
      };

      const headers = this.getHeaders(false, true);
      const txid = headers['x-txid'];
      headers['x-vfy'] = this.generateVfy(body, txid);

      const response = await fetch(`${this.baseURL}/api/auth/login`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body)
      });

      const data = await response.json();

      if (data.data && data.data.token) {
        this.token = data.data.token;
        console.log('✅ Login successful!');
        return { success: true, token: this.token, userId: data.data.id };
      } else {
        console.error('❌ Login failed:', data);
        return { success: false, error: data.message || 'Unknown error' };
      }
    } catch (error) {
      console.error('❌ Login error:', error.message);
      return { success: false, error: error.message };
    }
  }

  // Login with Google ID Token
  async loginWithGoogle(googleIdToken) {
    try {
      const body = {
        token: googleIdToken,
        deviceId: this.deviceId
      };

      const headers = this.getHeaders(false, false, true); // Pass true for isGoogleLogin
      const txid = headers['x-txid'];
      headers['x-vfy'] = this.generateVfy(body, txid);

      const response = await fetch(`${this.baseURL}/api/auth/login/google`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body)
      });

      const data = await response.json();

      if (data.data && data.data.token) {
        this.token = data.data.token;
        console.log('✅ Google Login successful!');
        return { 
          success: true, 
          token: this.token, 
          userId: data.data.id,
          email: data.data.email || null,
          isNewUser: data.data.isNewUser || false
        };
      } else {
        console.error('❌ Google Login failed:', data);
        return { success: false, error: data.message || 'Unknown error' };
      }
    } catch (error) {
      console.error('❌ Google Login error:', error.message);
      return { success: false, error: error.message };
    }
  }

  // Check-in
  async checkIn() {
    if (!this.token) {
      const loginResult = await this.login();
      if (!loginResult.success) {
        return loginResult;
      }
    }

    try {
      const body = {};
      const headers = this.getHeaders(true, true);
      const txid = headers['x-txid'];
      headers['x-vfy'] = this.generateVfy(body, txid);

      const response = await fetch(`${this.baseURL}/api/check-in`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body)
      });

      const data = await response.json();

      if (response.ok) {
        console.log('✅ Check-in successful!');
        return { success: true, data };
      } else {
        console.error('❌ Check-in failed:', data);
        return { success: false, error: data.message || 'Check-in failed' };
      }
    } catch (error) {
      console.error('❌ Check-in error:', error.message);
      return { success: false, error: error.message };
    }
  }

  // Get user info (Me query)
  async getMe() {
    if (!this.token) {
      const loginResult = await this.login();
      if (!loginResult.success) {
        return loginResult;
      }
    }

    try {
      const query = {
        operationName: 'MeForHome',
        variables: {},
        extensions: {
          clientLibrary: {
            name: '@apollo/client',
            version: '4.2.6'
          }
        },
        query: `
          fragment MeCoreFields on User {
            id
            completedOnboarding
            phone
            hasPassword
            __typename
          }

          fragment MeHomeFields on User {
            name
            avatar
            email
            appleEmail
            currentCoin
            pendingCoin
            accumulatedCoin
            currentCheckIn
            eligibleForNewUserChallenge
            completedNewUserChallenge
            __typename
          }

          fragment MeRankFields on Rank {
            name
            image
            targetPointNextRank
            resetRankDate
            benefitDescription
            color
            __typename
          }

          query MeForHome {
            me {
              ...MeCoreFields
              ...MeHomeFields
              rank {
                ...MeRankFields
                __typename
              }
              __typename
            }
          }
        `
      };

      const response = await fetch(`${this.baseURL}/graphql/MeForHome`, {
        method: 'POST',
        headers: this.getGraphQLHeaders(),
        body: JSON.stringify(query)
      });

      const data = await response.json();

      if (data.data && data.data.me) {
        const user = data.data.me;
        console.log('✅ User info fetched successfully!');
        return {
          success: true,
          user: {
            id: user.id,
            name: user.name,
            phone: user.phone,
            email: user.email,
            appleEmail: user.appleEmail,
            currentCoin: user.currentCoin,
            pendingCoin: user.pendingCoin,
            accumulatedCoin: user.accumulatedCoin,
            currentCheckIn: user.currentCheckIn,
            rank: user.rank
          }
        };
      } else {
        console.error('❌ Failed to fetch user info:', data);
        return { success: false, error: 'Failed to fetch user info' };
      }
    } catch (error) {
      console.error('❌ Get user info error:', error.message);
      return { success: false, error: error.message };
    }
  }

  // Auto check-in and get user info
  async autoCheckIn() {
    console.log('\n🤖 Starting auto check-in process...');
    console.log(`⏰ Time: ${new Date().toLocaleString('vi-VN')}`);

    // Step 1: Check-in
    const checkInResult = await this.checkIn();
    
    if (!checkInResult.success) {
      console.log('⚠️ Check-in failed, but continuing to fetch user info...');
    }

    // Step 2: Get user info
    const userResult = await this.getMe();

    return {
      checkIn: checkInResult,
      user: userResult,
      timestamp: new Date().toISOString()
    };
  }

  getDailyTaskHeaders() {
    return {
      'accept': 'application/json',
      'content-type': 'application/json',
      'cookie': `auth_token=${this.token}`
    };
  }

  // Fetch daily sub-tasks from mini-apps.piggi.vn
  async getDailyTasks() {
    if (!this.token) {
      const loginResult = await this.login();
      if (!loginResult.success) return loginResult;
    }

    try {
      const response = await fetch(`${this.miniAppBaseURL}/api/daily-task/list`, {
        method: 'GET',
        headers: this.getDailyTaskHeaders()
      });

      const data = await response.json();
      if (!response.ok) {
        return { success: false, error: data.error || data.message || `HTTP ${response.status}` };
      }

      return { success: true, ...data };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  // Complete a single daily sub-task via /redirect
  async completeDailyTask(taskId) {
    if (!this.token) {
      const loginResult = await this.login();
      if (!loginResult.success) return loginResult;
    }

    try {
      const response = await fetch(`${this.miniAppBaseURL}/api/daily-task/${taskId}/redirect`, {
        method: 'POST',
        headers: this.getDailyTaskHeaders()
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        return { success: false, error: data.error || data.message || `HTTP ${response.status}` };
      }

      return { success: true, data };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  // Run all available daily sub-tasks sequentially
  async runDailyTasks({ maxWaitMs = 15000, onTaskComplete } = {}) {
    const completed = [];
    let pendingWait = 0;
    let lastList = null;

    for (let step = 0; step < 10; step++) {
      const list = await this.getDailyTasks();
      if (!list.success) {
        return { success: false, error: list.error, completed };
      }
      lastList = list;

      const tasks = list.tasks || [];
      const currentEntry = tasks.find((t) => t.status === 'CURRENT');
      const next = list.nextTask;

      if (!currentEntry) {
        if (next?.hasNext && next.wait > 0) {
          const waitMs = next.wait * 1000;
          if (waitMs <= maxWaitMs) {
            await new Promise((r) => setTimeout(r, waitMs + 300));
            continue;
          }
          pendingWait = next.wait;
        }
        break;
      }

      if (next?.wait > 0) {
        const waitMs = next.wait * 1000;
        if (waitMs <= maxWaitMs) {
          await new Promise((r) => setTimeout(r, waitMs + 300));
        } else {
          pendingWait = next.wait;
          break;
        }
      }

      const task = currentEntry.task;
      const res = await this.completeDailyTask(task.id);
      if (!res.success) {
        return {
          success: false,
          error: res.error,
          completed,
          pendingWait
        };
      }

      const doneItem = {
        id: task.id,
        name: task.name,
        point: task.point || 0,
        data: res.data
      };
      completed.push(doneItem);
      if (onTaskComplete) onTaskComplete(doneItem);
    }

    const finalList = await this.getDailyTasks();
    const summary = finalList.success ? finalList : lastList;

    return {
      success: true,
      completed,
      earnedPoints: completed.reduce((sum, item) => sum + (item.point || 0), 0),
      completedCount: summary?.completedCount ?? completed.length,
      totalTasks: summary?.tasks?.length ?? completed.length,
      totalPoints: summary?.totalPoints ?? 0,
      pendingWait,
      tasks: summary?.tasks || []
    };
  }

  // Fetch voucher codes from a Deal Feed category (42 = New users)
  // shortcut: fetches page 1 (20 posts) live without DB cache, upgrade to pagination/cache if >20 posts/day
  async getCategoryVouchers(categoryId = 42, { range = 'today', limit = 20 } = {}) {
    if (!this.token) {
      const loginResult = await this.login();
      if (!loginResult.success) return loginResult;
    }

    try {
      const query = {
        operationName: 'GetCategoryWithPosts',
        variables: { id: categoryId, page: 1, limit },
        query: `
          query GetCategoryWithPosts($id: Int!, $page: Int = 1, $limit: Int = 20) {
            category(id: $id) {
              id
              name
              posts(page: $page, limit: $limit) {
                items {
                  id
                  content
                  createdAt
                  author { name }
                }
              }
            }
          }
        `
      };

      const response = await fetch(`${this.baseURL}/graphql/GetCategoryWithPosts`, {
        method: 'POST',
        headers: this.getGraphQLHeaders(),
        body: JSON.stringify(query)
      });

      const data = await response.json();
      const posts = data?.data?.category?.posts?.items;
      if (!response.ok || !Array.isArray(posts)) {
        return { success: false, error: data?.errors?.[0]?.message || 'Failed to fetch category posts' };
      }

      const todayKey = vnDateKey(Date.now());
      const cutoffMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
      const vouchers = [];
      const seenCodes = new Set();

      for (const post of posts) {
        if (!post.createdAt) continue;
        const inRange = range === '7d'
          ? new Date(post.createdAt).getTime() >= cutoffMs
          : vnDateKey(post.createdAt) === todayKey;
        if (!inRange) continue;

        const { codes, summary } = extractVouchersFromHtml(post.content || '');
        for (const entry of codes) {
          if (seenCodes.has(entry.code)) continue;
          seenCodes.add(entry.code);
          vouchers.push({
            code: entry.code,
            link: entry.link,
            postId: post.id,
            summary,
            author: post.author?.name || null,
            createdAt: post.createdAt
          });
        }
      }

      return {
        success: true,
        category: data.data.category.name,
        range,
        date: todayKey,
        vouchers
      };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }
}

export default PiggiAPI;
