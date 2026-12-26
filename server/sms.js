import { ALLOW_DEV_OTP_CONSOLE, IS_PRODUCTION } from './config.js';
import { decryptJson } from './security.js';

export function resolveSmsConfig(settings) {
  const stored = settings?.sms || {};
  let storedSecrets = {};
  if (stored.secretsEncrypted) {
    try {
      storedSecrets = decryptJson(stored.secretsEncrypted) || {};
    } catch {
      storedSecrets = {};
    }
  }

  const provider = (process.env.SMS_PROVIDER && process.env.SMS_PROVIDER !== 'none'
    ? process.env.SMS_PROVIDER
    : stored.provider || 'none').toLowerCase();

  return {
    provider,
    msg91: {
      authKey: process.env.MSG91_AUTH_KEY || storedSecrets.msg91AuthKey || '',
      templateId: process.env.MSG91_TEMPLATE_ID || stored.msg91TemplateId || '',
      senderId: process.env.MSG91_SENDER_ID || stored.msg91SenderId || 'PLSATT',
    },
    twilio: {
      accountSid: process.env.TWILIO_ACCOUNT_SID || storedSecrets.twilioAccountSid || '',
      authToken: process.env.TWILIO_AUTH_TOKEN || storedSecrets.twilioAuthToken || '',
      fromNumber: process.env.TWILIO_FROM_NUMBER || stored.twilioFromNumber || '',
    },
    fast2sms: {
      apiKey: process.env.FAST2SMS_API_KEY || storedSecrets.fast2smsApiKey || '',
      senderId: process.env.FAST2SMS_SENDER_ID || stored.fast2smsSenderId || 'PLSATT',
      messageId: process.env.FAST2SMS_MESSAGE_ID || stored.fast2smsMessageId || '',
    },
    webhook: {
      url: process.env.SMS_WEBHOOK_URL || stored.webhookUrl || '',
      bearer: process.env.SMS_WEBHOOK_BEARER || storedSecrets.webhookBearer || '',
    },
  };
}

export function isSmsConfigured(settings) {
  const cfg = resolveSmsConfig(settings);
  if (cfg.provider === 'msg91') return Boolean(cfg.msg91.authKey && cfg.msg91.templateId);
  if (cfg.provider === 'twilio') return Boolean(cfg.twilio.accountSid && cfg.twilio.authToken && cfg.twilio.fromNumber);
  if (cfg.provider === 'fast2sms') return Boolean(cfg.fast2sms.apiKey);
  if (cfg.provider === 'webhook') return Boolean(cfg.webhook.url);
  return false;
}

export async function sendOtpSms(phone, otp, settings) {
  const cfg = resolveSmsConfig(settings);
  const message = `Your PulseAttend verification code is ${otp}. It expires in 5 minutes. Do not share this code.`;

  if (cfg.provider === 'msg91') {
    if (!cfg.msg91.authKey || !cfg.msg91.templateId) {
      throw makeSmsConfigError('MSG91 credentials (Auth Key and Template ID) are incomplete.');
    }
    const mobile = phone.replace(/^\+/, '');
    const res = await fetch('https://control.msg91.com/api/v5/otp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        authkey: cfg.msg91.authKey,
      },
      body: JSON.stringify({
        template_id: cfg.msg91.templateId,
        mobile,
        otp,
        sender: cfg.msg91.senderId,
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw makeSmsDeliveryError(`MSG91 rejected request (HTTP ${res.status}): ${body.slice(0, 180)}`);
    }
    return { provider: 'msg91', delivered: true };
  }

  if (cfg.provider === 'twilio') {
    if (!cfg.twilio.accountSid || !cfg.twilio.authToken || !cfg.twilio.fromNumber) {
      throw makeSmsConfigError('Twilio credentials (Account SID, Auth Token, From Number) are incomplete.');
    }
    const url = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(cfg.twilio.accountSid)}/Messages.json`;
    const auth = Buffer.from(`${cfg.twilio.accountSid}:${cfg.twilio.authToken}`).toString('base64');
    const body = new URLSearchParams({
      To: phone,
      From: cfg.twilio.fromNumber,
      Body: message,
    });
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw makeSmsDeliveryError(`Twilio rejected request (HTTP ${res.status}): ${text.slice(0, 180)}`);
    }
    return { provider: 'twilio', delivered: true };
  }

  if (cfg.provider === 'fast2sms') {
    if (!cfg.fast2sms.apiKey) {
      throw makeSmsConfigError('Fast2SMS API key is missing.');
    }
    const digits10 = phone.replace(/^\+91/, '').replace(/\D/g, '');
    const payload = cfg.fast2sms.messageId
      ? {
          route: 'dlt',
          sender_id: cfg.fast2sms.senderId,
          message: cfg.fast2sms.messageId,
          variables_values: otp,
          numbers: digits10,
        }
      : {
          route: 'otp',
          variables_values: otp,
          numbers: digits10,
        };
    const res = await fetch('https://www.fast2sms.com/dev/bulkV2', {
      method: 'POST',
      headers: {
        authorization: cfg.fast2sms.apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw makeSmsDeliveryError(`Fast2SMS rejected request (HTTP ${res.status}): ${text.slice(0, 180)}`);
    }
    return { provider: 'fast2sms', delivered: true };
  }

  if (cfg.provider === 'webhook') {
    if (!cfg.webhook.url) {
      throw makeSmsConfigError('SMS webhook URL is missing.');
    }
    const headers = { 'Content-Type': 'application/json' };
    if (cfg.webhook.bearer) headers.Authorization = `Bearer ${cfg.webhook.bearer}`;
    const res = await fetch(cfg.webhook.url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ phone, otp, message, ttlSeconds: 300 }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw makeSmsDeliveryError(`SMS webhook failed (HTTP ${res.status}): ${text.slice(0, 180)}`);
    }
    return { provider: 'webhook', delivered: true };
  }

  // Strictly block mock/bypass OTP in production mode.
  if (IS_PRODUCTION) {
    throw makeSmsConfigError(
      'SMS OTP provider is not configured. In production mode, OTP mocking and bypass are disabled. Configure MSG91, Twilio, Fast2SMS, or an SMS Webhook via .env or Admin Settings.'
    );
  }

  // Explicit development-only stdout transport (still never returned in API JSON and never bypasses verification).
  if (ALLOW_DEV_OTP_CONSOLE) {
    console.log(`[DEV-ONLY SMS] Phone: ${phone} | OTP: ${otp} | Expires: 5m`);
    return { provider: 'dev-console', delivered: true };
  }

  throw makeSmsConfigError(
    'No SMS provider configured. Configure MSG91/Twilio/Fast2SMS/Webhook, or in development set ALLOW_DEV_OTP_CONSOLE=true in .env.'
  );
}

function makeSmsConfigError(message) {
  const err = new Error(message);
  err.status = 503;
  err.code = 'SMS_PROVIDER_NOT_CONFIGURED';
  return err;
}

function makeSmsDeliveryError(message) {
  const err = new Error(message);
  err.status = 502;
  err.code = 'SMS_DELIVERY_FAILED';
  return err;
}
