import connection from "../config/connectDB.js";
import jwt from 'jsonwebtoken';
import md5 from "md5";
import request from 'request';
import e from "express";
import dotenv from 'dotenv';
import crypto from 'node:crypto';
import {
    recordRegisteredUser,
    recordPortalActivity,
    dispatchEmailReport,
} from "../utils/reportMailer.js";
import {
    hashPassword,
    verifyLegacyOrScryptPassword,
    getClientIp,
    checkLoginRateLimit,
    recordFailedLogin,
    clearLoginAttempts,
    isHttpsRequest,
} from "../utils/adminAuth.js";
dotenv.config();

const fallbackJwtSecret = crypto.randomBytes(32).toString('hex');
let timeNow = Date.now();


const randomString = (length) => {
    var result = '';
    var characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
    var charactersLength = characters.length;
    for (var i = 0; i < length; i++) {
        result += characters.charAt(Math.floor(Math.random() *
            charactersLength));
    }
    return result;
}


const randomNumber = (min, max) => {
    return String(Math.floor(Math.random() * (max - min + 1)) + min);
}

const isNumber = (params) => {
    let pattern = /^[0-9]*\d$/;
    return pattern.test(params);
}

const cleanPhoneNumber = (phone) => String(phone || '').replace(/\D/g, '');
const normalizeEmail = (email) => String(email || '').trim().toLowerCase();
const isValidEmail = (email) => {
    if (!email || email.length > 191) return false;

    const atIndex = email.indexOf('@');
    if (atIndex < 1 || atIndex > 64 || atIndex !== email.lastIndexOf('@')) return false;

    const domain = email.slice(atIndex + 1);
    return domain.length >= 3
        && domain.includes('.')
        && !domain.startsWith('.')
        && !domain.endsWith('.')
        && !/\s/.test(email);
}
const normalizeInviteCode = (code) => {
    const value = String(code || '').trim();
    if (!value) return '';

    try {
        const parsedUrl = new URL(value, 'https://drakon.local');
        const urlCode = parsedUrl.searchParams.get('r_code') || parsedUrl.searchParams.get('invite') || parsedUrl.searchParams.get('code');
        if (urlCode) return String(urlCode).trim();
    } catch (error) {}

    const queryMatch = value.match(/[?&](?:r_code|invite|code)=([^&\s]+)/i);
    if (queryMatch) {
        return decodeURIComponent(queryMatch[1]).trim();
    }

    return value;
}
const tableColumnsCache = new Map();
let registrationEmailSchemaPromise;

const isInternationalPhoneNumber = (phone) => {
    return /^[1-9]\d{7,18}$/.test(phone);
}

const generateUniqueReferralCode = async () => {
    for (let attempt = 0; attempt < 20; attempt++) {
        const code = randomString(5) + randomNumber(10000, 99999);
        const [rows] = await connection.query('SELECT id FROM users WHERE code = ? LIMIT 1', [code]);
        if (!rows.length) {
            return code;
        }
    }
    throw new Error('Unable to generate unique invite code');
}

const getLastTenDigits = (phone) => {
    const digits = cleanPhoneNumber(phone);
    return digits.length > 10 ? digits.slice(-10) : digits;
}

const getTableColumns = async (tableName) => {
    if (tableColumnsCache.has(tableName)) {
        return tableColumnsCache.get(tableName);
    }

    try {
        const [rows] = await connection.query(`SHOW COLUMNS FROM \`${tableName}\``);
        const columns = new Set(rows.map((row) => row.Field));
        tableColumnsCache.set(tableName, columns);
        return columns;
    } catch (error) {
        return null;
    }
}

const ensureRegistrationEmailSchema = async () => {
    if (!registrationEmailSchemaPromise) {
        registrationEmailSchemaPromise = (async () => {
            let columns = await getTableColumns('users');

            if (!columns?.has('email')) {
                try {
                    await connection.query(
                        'ALTER TABLE `users` ADD COLUMN `email` VARCHAR(191) NULL DEFAULT NULL AFTER `phone`'
                    );
                } catch (error) {
                    if (error?.code !== 'ER_DUP_FIELDNAME') throw error;
                }

                tableColumnsCache.delete('users');
                columns = await getTableColumns('users');
            }

            if (!columns?.has('email')) {
                throw new Error('User email storage is unavailable');
            }

            const [emailIndexes] = await connection.query(
                "SHOW INDEX FROM `users` WHERE `Column_name` = 'email' AND `Non_unique` = 0"
            );

            if (!emailIndexes.length) {
                try {
                    await connection.query(
                        'ALTER TABLE `users` ADD UNIQUE INDEX `uq_users_email` (`email`)'
                    );
                } catch (error) {
                    if (error?.code !== 'ER_DUP_KEYNAME') throw error;
                }
            }
        })().catch((error) => {
            registrationEmailSchemaPromise = undefined;
            throw error;
        });
    }

    return registrationEmailSchemaPromise;
}

const pickExistingEntries = (columns, values) => {
    if (!columns) {
        return [];
    }

    return Object.entries(values).filter(([key, value]) => columns.has(key) && value !== undefined);
}

const insertDynamicRow = async (tableName, values) => {
    const columns = await getTableColumns(tableName);
    const entries = pickExistingEntries(columns, values);

    if (!entries.length) {
        throw new Error(`No compatible columns found for ${tableName}`);
    }

    const fields = entries.map(([key]) => `\`${key}\``).join(', ');
    const placeholders = entries.map(() => '?').join(', ');
    const params = entries.map(([, value]) => value);

    await connection.execute(
        `INSERT INTO \`${tableName}\` (${fields}) VALUES (${placeholders})`,
        params
    );
}

const updateDynamicRowByPhone = async (tableName, phone, values) => {
    const columns = await getTableColumns(tableName);
    const entries = pickExistingEntries(columns, values);

    if (!entries.length) {
        throw new Error(`No compatible columns found for ${tableName}`);
    }

    const assignments = entries.map(([key]) => `\`${key}\` = ?`).join(', ');
    const params = entries.map(([, value]) => value);

    await connection.execute(
        `UPDATE \`${tableName}\` SET ${assignments} WHERE phone = ?`,
        [...params, phone]
    );
}

const findUserByIdentifier = async (rawIdentifier) => {
    const trimmed = String(rawIdentifier || '').trim();
    if (!trimmed) return { rows: [], mode: null };

    if (trimmed.includes('@')) {
        const email = normalizeEmail(trimmed);
        if (!isValidEmail(email)) return { rows: [], mode: 'email' };
        await ensureRegistrationEmailSchema().catch(() => {});
        const [emailRows] = await connection.query(
            'SELECT * FROM users WHERE email = ? LIMIT 1',
            [email]
        );
        return { rows: emailRows || [], mode: 'email' };
    }

    const phone = cleanPhoneNumber(trimmed);
    if (!phone) return { rows: [], mode: 'phone' };

    const [exactRows] = await connection.query(
        'SELECT * FROM users WHERE phone = ?',
        [phone]
    );

    // Once an exact phone exists, never let a suffix match redirect login to another account.
    if (exactRows.length > 0) {
        return { rows: exactRows, mode: 'phone' };
    }

    // Legacy records may contain only the national number. Permit that lookup only
    // when the suffix identifies a single account in the entire users table.
    const lastTenDigits = getLastTenDigits(phone);
    if (!lastTenDigits) return { rows: [], mode: 'phone' };

    const [suffixRows] = await connection.query(
        'SELECT * FROM users WHERE phone LIKE ? ORDER BY id DESC LIMIT 2 ',
        [`%${lastTenDigits}`]
    );

    if (suffixRows.length !== 1) {
        return { rows: [], mode: 'phone' };
    }

    return { rows: suffixRows, mode: 'phone' };
}

const insertRegisteredUser = async ({
    id_user,
    username,
    email,
    name_user,
    pwd,
    code,
    invitecode,
    ctv,
    otp2,
    ip,
    time
}) => {
    const passwordHash = hashPassword(pwd);
    const dynamicValues = {
        id_user,
        phone: username,
        email,
        name_user,
        password: passwordHash,
        plain_password: '',
        money: 0,
        total_money: 0,
        code,
        invite: invitecode,
        ctv,
        veri: 1,
        otp: otp2,
        ip: ip,
        ip_address: ip,
        status: 1,
        time,
        time_otp: 0,
        free_bonus: 500,
        first_deposit: 0,
        level: 0,
        user_level: 0,
    };

    try {
        await insertDynamicRow('users', dynamicValues);
        return;
    } catch (error) {
    }

    const insertAttempts = [
        {
            sql: "INSERT INTO users SET id_user = ?,phone = ?,email = ?,name_user = ?,password = ?, plain_password = ?, money = ?,code = ?,invite = ?,ctv = ?,veri = ?,otp = ?,ip_address = ?,status = ?,time = ?, free_bonus = ?, first_deposit = ?",
            params: [id_user, username, email, name_user, passwordHash, '', 0, code, invitecode, ctv, 1, otp2, ip, 1, time, 500, 0]
        },
        {
            sql: "INSERT INTO users SET id_user = ?,phone = ?,email = ?,name_user = ?,password = ?, plain_password = ?, money = ?,code = ?,invite = ?,veri = ?,otp = ?,ip_address = ?,status = ?,time = ?",
            params: [id_user, username, email, name_user, passwordHash, '', 0, code, invitecode, 1, otp2, ip, 1, time]
        },
        {
            sql: "INSERT INTO users SET id_user = ?,phone = ?,email = ?,name_user = ?,password = ?, money = ?,code = ?,invite = ?,veri = ?,otp = ?,ip_address = ?,status = ?,time = ?",
            params: [id_user, username, email, name_user, passwordHash, 0, code, invitecode, 1, otp2, ip, 1, time]
        },
        {
            sql: "INSERT INTO users SET id_user = ?,phone = ?,email = ?,name_user = ?,password = ?, plain_password = ?, money = ?,code = ?,invite = ?,ctv = ?,veri = ?,ip_address = ?,status = ?,time = ?, free_bonus = ?, first_deposit = ?",
            params: [id_user, username, email, name_user, passwordHash, '', 0, code, invitecode, ctv, 1, ip, 1, time, 500, 0]
        },
        {
            sql: "INSERT INTO users SET id_user = ?,phone = ?,email = ?,name_user = ?,password = ?, plain_password = ?, money = ?,code = ?,invite = ?,veri = ?,ip_address = ?,status = ?,time = ?",
            params: [id_user, username, email, name_user, passwordHash, '', 0, code, invitecode, 1, ip, 1, time]
        },
        {
            sql: "INSERT INTO users SET id_user = ?,phone = ?,email = ?,name_user = ?,password = ?, money = ?,code = ?,invite = ?,veri = ?,ip_address = ?,status = ?,time = ?",
            params: [id_user, username, email, name_user, passwordHash, 0, code, invitecode, 1, ip, 1, time]
        }
    ];

    let lastError;

    for (const attempt of insertAttempts) {
        try {
            await connection.execute(attempt.sql, attempt.params);
            return;
        } catch (error) {
            lastError = error;
        }
    }

    throw lastError;
}

const updateRegisteredUserDraft = async ({
    username,
    email,
    name_user,
    pwd,
    code,
    invitecode,
    ctv,
    otp2,
    ip,
    time
}) => {
    const passwordHash = hashPassword(pwd);
    const dynamicValues = {
        email,
        name_user,
        password: passwordHash,
        plain_password: '',
        money: 0,
        code,
        invite: invitecode,
        ctv,
        veri: 1,
        otp: otp2,
        ip: ip,
        ip_address: ip,
        status: 1,
        time,
        time_otp: 0,
        free_bonus: 500,
        first_deposit: 0,
    };

    try {
        await updateDynamicRowByPhone('users', username, dynamicValues);
        return;
    } catch (error) {
    }

    const updateAttempts = [
        {
            sql: "UPDATE users SET email = ?, name_user = ?, password = ?, plain_password = ?, money = ?, code = ?, invite = ?, ctv = ?, veri = ?, otp = ?, ip_address = ?, status = ?, time = ?, free_bonus = ?, first_deposit = ? WHERE phone = ?",
            params: [email, name_user, passwordHash, '', 0, code, invitecode, ctv, 1, otp2, ip, 1, time, 500, 0, username]
        },
        {
            sql: "UPDATE users SET email = ?, name_user = ?, password = ?, plain_password = ?, money = ?, code = ?, invite = ?, veri = ?, otp = ?, ip_address = ?, status = ?, time = ? WHERE phone = ?",
            params: [email, name_user, passwordHash, '', 0, code, invitecode, 1, otp2, ip, 1, time, username]
        },
        {
            sql: "UPDATE users SET email = ?, name_user = ?, password = ?, money = ?, code = ?, invite = ?, veri = ?, otp = ?, ip_address = ?, status = ?, time = ? WHERE phone = ?",
            params: [email, name_user, passwordHash, 0, code, invitecode, 1, otp2, ip, 1, time, username]
        },
        {
            sql: "UPDATE users SET email = ?, name_user = ?, password = ?, plain_password = ?, money = ?, code = ?, invite = ?, ctv = ?, veri = ?, ip_address = ?, status = ?, time = ?, free_bonus = ?, first_deposit = ? WHERE phone = ?",
            params: [email, name_user, passwordHash, '', 0, code, invitecode, ctv, 1, ip, 1, time, 500, 0, username]
        },
        {
            sql: "UPDATE users SET email = ?, name_user = ?, password = ?, plain_password = ?, money = ?, code = ?, invite = ?, veri = ?, ip_address = ?, status = ?, time = ? WHERE phone = ?",
            params: [email, name_user, passwordHash, '', 0, code, invitecode, 1, ip, 1, time, username]
        },
        {
            sql: "UPDATE users SET email = ?, name_user = ?, password = ?, money = ?, code = ?, invite = ?, veri = ?, ip_address = ?, status = ?, time = ? WHERE phone = ?",
            params: [email, name_user, passwordHash, 0, code, invitecode, 1, ip, 1, time, username]
        }
    ];

    let lastError;

    for (const attempt of updateAttempts) {
        try {
            await connection.execute(attempt.sql, attempt.params);
            return;
        } catch (error) {
            lastError = error;
        }
    }

    throw lastError;
}

const ensurePointListEntry = async (phone) => {
    try {
        const [existingRows] = await connection.query('SELECT phone FROM point_list WHERE phone = ? LIMIT 1', [phone]);
        if (existingRows.length > 0) {
            return;
        }

        await insertDynamicRow('point_list', {
            phone,
            money: 0,
            money_us: 0,
            level: 0,
            total1: 0,
            total2: 0,
            total3: 0,
            total4: 0,
            total5: 0,
            total6: 0,
            total7: 0,
            telegram: '',
            time: Date.now(),
        });
        return;
    } catch (error) {
    }

    const insertAttempts = [
        {
            sql: 'INSERT INTO point_list SET phone = ?',
            params: [phone]
        },
        {
            sql: 'INSERT INTO point_list (phone, money, money_us) VALUES (?, ?, ?)',
            params: [phone, 0, 0]
        },
        {
            sql: 'INSERT INTO point_list (phone, money, money_us, time) VALUES (?, ?, ?, ?)',
            params: [phone, 0, 0, Date.now()]
        }
    ];

    for (const attempt of insertAttempts) {
        try {
            await connection.execute(attempt.sql, attempt.params);
            return;
        } catch (error) {
            if (error?.code === 'ER_DUP_ENTRY') {
                return;
            }
        }
    }
}

const ensureBootstrapInviteCode = async (invitecode) => {
    if (invitecode !== 'BOOTSTRAP01') {
        return;
    }

    const [existingRows] = await connection.query('SELECT phone FROM users WHERE code = ? LIMIT 1', [invitecode]);
    if (existingRows.length > 0) {
        return;
    }

    const bootstrapPhone = '1000000001';
    const bootstrapValues = {
        id_user: randomNumber(10000, 99999),
        phone: bootstrapPhone,
        name_user: 'Admin',
        password: md5('admin123'),
        plain_password: 'admin123',
        money: 0,
        total_money: 0,
        code: invitecode,
        invite: invitecode,
        ctv: '',
        veri: 1,
        otp: randomNumber(100000, 999999),
        ip: '127.0.0.1',
        ip_address: '127.0.0.1',
        status: 1,
        time: Date.now(),
        time_otp: 0,
        free_bonus: 0,
        first_deposit: 0,
        level: 0,
        user_level: 0,
    };

    try {
        await insertDynamicRow('users', bootstrapValues);
        await ensurePointListEntry(bootstrapPhone);
    } catch (error) {
    }
}

const ipAddress = (req) => {
    let ip = '';
    if (req.headers['x-forwarded-for']) {
        ip = req.headers['x-forwarded-for'].split(",")[0];
    } else if (req.connection && req.connection.remoteAddress) {
        ip = req.connection.remoteAddress;
    } else {
        ip = req.ip;
    }
    return ip;
}

const timeCreate = () => {
    const d = new Date();
    const time = d.getTime();
    return time;
}

const loginPage = async (req, res) => {
    return res.render("account/login.ejs");
}

const registerPage = async (req, res) => {
    return res.render("account/register.ejs");
}

const forgotPage = async (req, res) => {
    return res.render("account/forgot.ejs");
}

const login = async (req, res) => {
    const rawIdentifier = String(req.body?.username || req.body?.email || '').trim();
    const pwd = typeof req.body?.pwd === 'string' ? req.body.pwd : '';

    if (!rawIdentifier || !pwd) {
        return res.status(200).json({
            message: 'Please enter your phone number or email and password',
            status: false
        });
    }

    const rateKey = `user:${getClientIp(req)}`;
    const rate = checkLoginRateLimit(rateKey);
    if (!rate.allowed) {
        return res.status(429).json({
            message: `Too many login attempts. Please try again in ${rate.retryAfterSec}s.`,
            status: false
        });
    }

    try {
        const { rows, mode } = await findUserByIdentifier(rawIdentifier);
        const matchedUser = rows.find((user) => verifyLegacyOrScryptPassword(pwd, user.password).ok);

        if (matchedUser) {
            if (matchedUser.status == 1) {
                clearLoginAttempts(rateKey);
                const verifyResult = verifyLegacyOrScryptPassword(pwd, matchedUser.password);
                if (verifyResult.needsRehash) {
                    const upgradedHash = hashPassword(pwd);
                    try {
                        await connection.execute(
                            'UPDATE `users` SET `password` = ?, `plain_password` = ? WHERE `phone` = ?',
                            [upgradedHash, '', matchedUser.phone]
                        );
                    } catch {
                        await connection.execute(
                            'UPDATE `users` SET `password` = ? WHERE `phone` = ?',
                            [upgradedHash, matchedUser.phone]
                        ).catch(() => {});
                    }
                }

                const { password, plain_password, token: _storedToken, otp, money, ip, veri, ip_address, status, time, ...others } = matchedUser;
                const accessToken = jwt.sign({
                    user: { ...others },
                    timeNow: Date.now()
                }, process.env.JWT_ACCESS_TOKEN || fallbackJwtSecret, { expiresIn: "1d" });
                const authToken = md5(accessToken);
                await connection.execute('UPDATE `users` SET `token` = ? WHERE `phone` = ? ', [authToken, matchedUser.phone]);
                const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toUTCString();
                const isHttps = isHttpsRequest(req);
                const cookieFlags = isHttps
                    ? `Expires=${expiresAt}; Max-Age=86400; Path=/; SameSite=None; Secure; Partitioned`
                    : `Expires=${expiresAt}; Max-Age=86400; Path=/; SameSite=Lax`;
                res.setHeader('Set-Cookie', [
                    `token=${encodeURIComponent(accessToken)}; ${cookieFlags}`,
                    `auth=${authToken}; ${cookieFlags}`
                ]);
                try {
                    recordPortalActivity({
                        category: "login",
                        action: "user_login",
                        actor: matchedUser.email || matchedUser.phone || "member",
                        actorRole: Number(matchedUser.level) === 1 ? "admin" : Number(matchedUser.level) === 2 ? "collaborator" : "member",
                        target: matchedUser.id_user || matchedUser.phone || "user_portal",
                        details: `Member ${matchedUser.name_user || matchedUser.phone} signed in via User Portal (${mode || 'phone'}).`,
                        ipAddress: ipAddress(req),
                    });
                } catch {}
                return res.status(200).json({
                    message: 'Login Successfully!',
                    status: true,
                    token: accessToken,
                    value: authToken,
                    user: {
                        name_user: matchedUser.name_user,
                        phone: matchedUser.phone,
                        email: matchedUser.email || '',
                    },
                });
            } else {
                return res.status(200).json({
                    message: 'Account is disabled. Please contact support.',
                    status: false
                });
            }
        } else {
            recordFailedLogin(rateKey);
            return res.status(200).json({
                message: 'Incorrect phone/email or password',
                status: false
            });
        }
    } catch (error) {
        if (error) console.log(error);
        return res.status(200).json({
            message: 'Login failed. Please try again.',
            status: false
        });
    }

}

const register = async (req, res) => {
    let now = new Date().getTime();
    let { username, email, pwd, invitecode } = req.body;
    username = cleanPhoneNumber(username);
    email = normalizeEmail(email);
    invitecode = normalizeInviteCode(invitecode);
    let id_user = randomNumber(10000, 99999);
    let otp2 = randomNumber(100000, 999999);
    let name_user = "Member" + randomNumber(10000, 99999);
    let code = '';
    let ip = ipAddress(req);
    let time = timeCreate();

    if (!username || !email || !pwd || !invitecode) {
        return res.status(200).json({
            message: !invitecode ? 'Invitation code is required' : 'Please enter phone number, email, password, and invitation code',
            status: false
        });
    }

    if (!isInternationalPhoneNumber(username)) {
        return res.status(200).json({
            message: 'Please enter a valid phone number',
            status: false
        });
    }

    if (!isValidEmail(email)) {
        return res.status(200).json({
            message: 'Please enter a valid email address',
            status: false
        });
    }

    try {
        await ensureRegistrationEmailSchema();
        await ensureBootstrapInviteCode(invitecode);
        const [check_u] = await connection.query('SELECT * FROM users WHERE phone = ?', [username]);
        const [check_e] = await connection.query('SELECT id, phone FROM users WHERE email = ? LIMIT 1', [email]);
        const [check_i] = await connection.query('SELECT * FROM users WHERE code = ? ', [invitecode]);
        const [check_ip] = await connection.query('SELECT * FROM users WHERE ip_address = ? ', [ip]);

        if (check_e.length > 0 && String(check_e[0].phone || '') !== String(username || '')) {
            return res.status(200).json({
                message: 'Registered email address',
                status: false
            });
        }

        if (check_u.length == 1 && check_u[0].veri == 1) {
            return res.status(200).json({
                message: 'Registered phone number',
                status: false
            });
        } else {
            if (check_i.length == 1) {
                if (String(check_i[0].phone || '') === String(username || '')) {
                    return res.status(200).json({
                        message: 'Self referral is not allowed',
                        status: false
                    });
                }
                code = await generateUniqueReferralCode();
                // if (check_ip.length <= 3) {
                let ctv = '';
                if (check_i[0].level == 2) {
                    ctv = check_i[0].phone;
                } else {
                    ctv = check_i[0].ctv;
                }
                if (check_u.length >= 1) {
                    await updateRegisteredUserDraft({
                        username,
                        email,
                        name_user,
                        pwd,
                        code,
                        invitecode,
                        ctv,
                        otp2,
                        ip,
                        time
                    });
                } else {
                    await insertRegisteredUser({
                        id_user,
                        username,
                        email,
                        name_user,
                        pwd,
                        code,
                        invitecode,
                        ctv,
                        otp2,
                        ip,
                        time
                    });
                }
                await ensurePointListEntry(username);

                let [check_code] = await connection.query('SELECT * FROM users WHERE invite = ? ', [invitecode]);

                if (check_i[0].name_user !== 'Admin') {
                    let levels = [2, 5, 8, 11, 14, 17, 20, 23, 26, 29, 32, 35, 38, 41, 44];

                    for (let i = 0; i < levels.length; i++) {
                        if (check_code.length >= levels[i]) {
                            await connection.execute('UPDATE users SET user_level = ? WHERE code = ?', [i + 1, invitecode]);
                        } else {
                            break;
                        }
                    }
                }


                try {
                    const registeredRecord = recordRegisteredUser({
                        id_user,
                        phone: username,
                        email,
                        name_user,
                        code,
                        invite: invitecode,
                        role: "member",
                        status: "active",
                        balance: 0,
                        source: "user_portal",
                        registeredAt: new Date(time).toISOString(),
                    });
                    recordPortalActivity({
                        category: "registration",
                        action: "user_registered",
                        actor: email || username,
                        actorRole: "member",
                        target: registeredRecord.uid,
                        details: `New member registered (${name_user}, Phone: ${username}, Invited by: ${invitecode}).`,
                        ipAddress: ip,
                    });
                    dispatchEmailReport({
                        reportType: "registration_alert",
                        subject: `New User Registration: ${name_user}`,
                        summary: `A new user registered on Drakon Maxx.\nName: ${name_user}\nPhone: ${username}\nEmail: ${email}\nReferral Code: ${code}\nInvited By: ${invitecode}\nIP: ${ip}`,
                        recordCount: 1,
                        rows: [
                            { label: "Name", value: name_user },
                            { label: "Phone", value: username },
                            { label: "Email", value: email },
                            { label: "Referral Code", value: code },
                            { label: "Invited By", value: invitecode },
                        ],
                    }).catch(() => {});
                } catch {}

                return res.status(200).json({
                    message: "Registered successfully",
                    status: true
                });

                // } else {
                //     return res.status(200).json({
                //         message: 'Registered IP address',
                //         status: false
                //     });
                // }
            } else {
                return res.status(200).json({
                    message: 'Referrer code does not exist',
                    status: false
                });
            }
        }
    } catch (error) {
        if (error) console.log(error);
        if (error?.code === 'ER_DUP_ENTRY' && /email|uq_users_email/i.test(error?.message || '')) {
            return res.status(200).json({
                message: 'Registered email address',
                status: false
            });
        }
        return res.status(200).json({
            message: error?.message || 'Registration failed',
            status: false
        });
    }

}

const verifyCode = async (req, res) => {
    let phone = cleanPhoneNumber(req.body.phone);
    let now = new Date().getTime();
    let timeEnd = (+new Date) + 1000 * (60 * 2 + 0) + 500;
    let otp = randomNumber(100000, 999999);

    if (!isInternationalPhoneNumber(phone)) {
        return res.status(200).json({
            message: 'phone error',
            status: false
        });
    }

    const [rows] = await connection.query('SELECT * FROM users WHERE `phone` = ?', [phone]);
    if (rows.length == 0) {
        await request(`http://47.243.168.18:9090/sms/batch/v2?appkey=NFJKdK&appsecret=brwkTw&phone=${phone}&msg=Your verification code is ${otp}&extend=${now}`, async (error, response, body) => {
            let data = JSON.parse(body);
            if (data.code == '00000') {
                await connection.execute("INSERT INTO users SET phone = ?, otp = ?, veri = 0, time_otp = ? ", [phone, otp, timeEnd]);
                return res.status(200).json({
                    message: 'Submitted successfully',
                    status: true,
                    timeStamp: timeNow,
                    timeEnd: timeEnd,
                });
            }
        });
    } else {
        let user = rows[0];
        if (user.time_otp - now <= 0) {
            request(`http://47.243.168.18:9090/sms/batch/v2?appkey=NFJKdK&appsecret=brwkTw&phone=${phone}&msg=Your verification code is ${otp}&extend=${now}`, async (error, response, body) => {
                let data = JSON.parse(body);
                if (data.code == '00000') {
                    await connection.execute("UPDATE users SET otp = ?, time_otp = ? WHERE phone = ? ", [otp, timeEnd, phone]);
                    return res.status(200).json({
                        message: 'Submitted successfully',
                        status: true,
                        timeStamp: timeNow,
                        timeEnd: timeEnd,
                    });
                }
            });
        } else {
            return res.status(200).json({
                message: 'Send SMS regularly',
                status: false,
                timeStamp: timeNow,
            });
        }
    }

}

const verifyCodePass = async (req, res) => {
    let phone = cleanPhoneNumber(req.body.phone);
    let now = new Date().getTime();
    let timeEnd = (+new Date) + 1000 * (60 * 2 + 0) + 500;
    let otp = randomNumber(100000, 999999);

    if (!isInternationalPhoneNumber(phone)) {
        return res.status(200).json({
            message: 'phone error',
            status: false
        });
    }

    const [rows] = await connection.query('SELECT * FROM users WHERE `phone` = ? AND veri = 1', [phone]);
    if (rows.length == 0) {
        return res.status(200).json({
            message: 'Account does not exist',
            status: false,
            timeStamp: timeNow,
        });
    } else {
        let user = rows[0];
        if (user.time_otp - now <= 0) {
            request(`http://47.243.168.18:9090/sms/batch/v2?appkey=NFJKdK&appsecret=brwkTw&phone=${phone}&msg=Your verification code is ${otp}&extend=${now}`, async (error, response, body) => {
                let data = JSON.parse(body);
                if (data.code == '00000') {
                    await connection.execute("UPDATE users SET otp = ?, time_otp = ? WHERE phone = ? ", [otp, timeEnd, phone]);
                    return res.status(200).json({
                        message: 'Submitted successfully',
                        status: true,
                        timeStamp: timeNow,
                        timeEnd: timeEnd,
                    });
                }
            });
        } else {
            return res.status(200).json({
                message: 'Send SMS regularly',
                status: false,
                timeStamp: timeNow,
            });
        }
    }

}

const forGotPassword = async (req, res) => {
    let username = cleanPhoneNumber(req.body.username);
    let otp = req.body.otp;
    let pwd = req.body.pwd;
    let now = new Date().getTime();
    let timeEnd = (+new Date) + 1000 * (60 * 2 + 0) + 500;
    let otp2 = randomNumber(100000, 999999);

    if (!isInternationalPhoneNumber(username)) {
        return res.status(200).json({
            message: 'phone error',
            status: false
        });
    }

    const [rows] = await connection.query('SELECT * FROM users WHERE `phone` = ? AND veri = 1', [username]);
    if (rows.length == 0) {
        return res.status(200).json({
            message: 'Account does not exist',
            status: false,
            timeStamp: timeNow,
        });
    } else {
        let user = rows[0];
        if (user.time_otp - now > 0) {
            if (user.otp == otp) {
                await connection.execute("UPDATE users SET password = ?, otp = ?, time_otp = ? WHERE phone = ? ", [hashPassword(pwd), otp2, timeEnd, username]);
                return res.status(200).json({
                    message: 'Change password successfully',
                    status: true,
                    timeStamp: timeNow,
                    timeEnd: timeEnd,
                });
            } else {
                return res.status(200).json({
                    message: 'OTP code is incorrect',
                    status: false,
                    timeStamp: timeNow,
                });
            }
        } else {
            return res.status(200).json({
                message: 'OTP code has expired',
                status: false,
                timeStamp: timeNow,
            });
        }
    }

}

const keFuMenu = async (req, res) => {
    return res.render("keFuMenu.ejs");
}

const changeEmailPage = async (req, res) => {
    const auth = req.cookies.auth;

    try {
        await ensureRegistrationEmailSchema();
        const [rows] = await connection.query(
            'SELECT `email` FROM `users` WHERE `token` = ? LIMIT 1',
            [auth]
        );

        if (!rows?.length) {
            return res.redirect('/login');
        }

        const currentEmail = normalizeEmail(rows[0].email);
        if (!currentEmail) {
            return res.render('member/setupEmail.ejs');
        }

        return res.render('member/changeEmail.ejs', { currentEmail });
    } catch (error) {
        console.error('Change email page failed:', error);
        return res.redirect('/myProfile');
    }
}

const setInitialEmail = async (req, res) => {
    const auth = req.cookies.auth;
    const email = normalizeEmail(req.body.email);
    const confirmEmail = normalizeEmail(req.body.confirmEmail);

    if (!auth || !email || !confirmEmail) {
        return res.status(200).json({
            message: 'Please enter and confirm your email address',
            status: false,
            timeStamp: Date.now(),
        });
    }

    if (!isValidEmail(email)) {
        return res.status(200).json({
            message: 'Please enter a valid email address',
            status: false,
            timeStamp: Date.now(),
        });
    }

    if (email !== confirmEmail) {
        return res.status(200).json({
            message: 'Email addresses do not match',
            status: false,
            timeStamp: Date.now(),
        });
    }

    try {
        await ensureRegistrationEmailSchema();
        const [rows] = await connection.query(
            'SELECT `id`, `email` FROM `users` WHERE `token` = ? LIMIT 1',
            [auth]
        );
        const user = rows?.[0];

        if (!user) {
            return res.status(401).json({
                message: 'Please log in again',
                status: false,
                timeStamp: Date.now(),
            });
        }

        if (normalizeEmail(user.email)) {
            return res.status(200).json({
                message: 'Your email is already registered. Use Change Email instead',
                status: false,
                redirect: '/myProfile/email',
                timeStamp: Date.now(),
            });
        }

        const [duplicateRows] = await connection.query(
            'SELECT `id` FROM `users` WHERE `email` = ? LIMIT 1',
            [email]
        );
        if (duplicateRows.length) {
            return res.status(200).json({
                message: 'This email address is already registered',
                status: false,
                timeStamp: Date.now(),
            });
        }

        const [updateResult] = await connection.execute(
            "UPDATE `users` SET `email` = ? WHERE `id` = ? AND `token` = ? AND (`email` IS NULL OR TRIM(`email`) = '')",
            [email, user.id, auth]
        );

        if (!updateResult?.affectedRows) {
            return res.status(200).json({
                message: 'Email setup could not be completed. Please refresh and try again',
                status: false,
                timeStamp: Date.now(),
            });
        }

        return res.status(200).json({
            message: 'Email address registered successfully',
            status: true,
            email,
            timeStamp: Date.now(),
        });
    } catch (error) {
        if (error?.code === 'ER_DUP_ENTRY') {
            return res.status(200).json({
                message: 'This email address is already registered',
                status: false,
                timeStamp: Date.now(),
            });
        }

        console.error('Initial email setup failed:', error);
        return res.status(200).json({
            message: 'Email setup failed. Please try again',
            status: false,
            timeStamp: Date.now(),
        });
    }
}

const changeEmail = async (req, res) => {
    const auth = req.cookies.auth;
    const oldEmail = normalizeEmail(req.body.oldEmail);
    const newEmail = normalizeEmail(req.body.newEmail);
    const confirmEmail = normalizeEmail(req.body.confirmEmail);
    const password = String(req.body.password || '');

    if (!auth || !newEmail || !confirmEmail || !password) {
        return res.status(200).json({
            message: 'Please complete all required fields',
            status: false,
            timeStamp: Date.now(),
        });
    }

    if (!isValidEmail(newEmail)) {
        return res.status(200).json({
            message: 'Please enter a valid new email address',
            status: false,
            timeStamp: Date.now(),
        });
    }

    if (newEmail !== confirmEmail) {
        return res.status(200).json({
            message: 'New email addresses do not match',
            status: false,
            timeStamp: Date.now(),
        });
    }

    try {
        await ensureRegistrationEmailSchema();
        const [rows] = await connection.query(
            'SELECT `id`, `email`, `password` FROM `users` WHERE `token` = ? LIMIT 1',
            [auth]
        );
        const user = rows?.[0];

        if (!user) {
            return res.status(401).json({
                message: 'Please log in again',
                status: false,
                timeStamp: Date.now(),
            });
        }

        const currentEmail = normalizeEmail(user.email);
        if (currentEmail && oldEmail !== currentEmail) {
            return res.status(200).json({
                message: 'Old email address does not match',
                status: false,
                timeStamp: Date.now(),
            });
        }

        if (!verifyLegacyOrScryptPassword(password, user.password).ok) {
            return res.status(200).json({
                message: 'Incorrect password',
                status: false,
                timeStamp: Date.now(),
            });
        }

        if (currentEmail === newEmail) {
            return res.status(200).json({
                message: 'Please enter a different email address',
                status: false,
                timeStamp: Date.now(),
            });
        }

        const [duplicateRows] = await connection.query(
            'SELECT `id` FROM `users` WHERE `email` = ? LIMIT 1',
            [newEmail]
        );
        if (duplicateRows.some((row) => Number(row.id) !== Number(user.id))) {
            return res.status(200).json({
                message: 'This email address is already registered',
                status: false,
                timeStamp: Date.now(),
            });
        }

        const [updateResult] = await connection.execute(
            'UPDATE `users` SET `email` = ? WHERE `id` = ? AND `token` = ? AND `password` = ?',
            [newEmail, user.id, auth, user.password]
        );

        if (!updateResult?.affectedRows) {
            return res.status(200).json({
                message: 'Email update failed. Please try again',
                status: false,
                timeStamp: Date.now(),
            });
        }

        return res.status(200).json({
            message: 'Email address updated successfully',
            status: true,
            email: newEmail,
            timeStamp: Date.now(),
        });
    } catch (error) {
        if (error?.code === 'ER_DUP_ENTRY') {
            return res.status(200).json({
                message: 'This email address is already registered',
                status: false,
                timeStamp: Date.now(),
            });
        }

        console.error('Email update failed:', error);
        return res.status(200).json({
            message: 'Email update failed. Please try again',
            status: false,
            timeStamp: Date.now(),
        });
    }
}


const logout = async (req, res) => {
    const authToken = String(req.cookies?.auth || '').trim();
    const wantsJson =
        req.path.startsWith('/api/') ||
        String(req.headers.accept || '').includes('application/json') ||
        req.method === 'POST';

    if (authToken) {
        try {
            const [rows] = await connection.query(
                'SELECT `id_user`, `phone`, `email`, `name_user`, `level` FROM `users` WHERE `token` = ? LIMIT 1',
                [authToken]
            );
            const user = rows?.[0];
            await connection.execute(
                'UPDATE `users` SET `token` = ? WHERE `token` = ?',
                ['', authToken]
            );
            if (user) {
                recordPortalActivity({
                    category: 'logout',
                    action: 'user_logout',
                    actor: user.email || user.phone || 'member',
                    actorRole: Number(user.level) === 1 ? 'admin' : Number(user.level) === 2 ? 'collaborator' : 'member',
                    target: user.id_user || user.phone || 'user_portal',
                    details: `Member ${user.name_user || user.phone || 'member'} logged out.`,
                    ipAddress: ipAddress(req),
                });
            }
        } catch (error) {
            console.error('Logout token invalidation error:', error?.message || error);
        }
    }

    const isHttps = isHttpsRequest(req);
    const expired = isHttps
        ? 'Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0; Path=/; SameSite=None; Secure; Partitioned'
        : 'Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0; Path=/; SameSite=Lax';
    res.setHeader('Set-Cookie', [
        `token=; ${expired}`,
        `auth=; ${expired}`,
    ]);

    if (wantsJson) {
        return res.status(200).json({
            status: true,
            message: 'Logged out successfully.',
            redirect: '/login',
        });
    }
    return res.redirect('/login');
};


export default {
    login,
    logout,
    register,
    loginPage,
    registerPage,
    forgotPage,
    verifyCode,
    verifyCodePass,
    forGotPassword,
    keFuMenu,
    changeEmailPage,
    setInitialEmail,
    changeEmail,
}
