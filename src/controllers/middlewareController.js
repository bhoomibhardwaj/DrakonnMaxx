import connection from '../config/connectDB.js';
import { isHttpsRequest } from '../utils/adminAuth.js';

const setNoStoreHeaders = (res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
};

const clearUserSessionCookies = (req, res) => {
    const isHttps = isHttpsRequest(req);
    const expired = isHttps
        ? 'Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0; Path=/; SameSite=None; Secure; Partitioned'
        : 'Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0; Path=/; SameSite=Lax';
    res.setHeader('Set-Cookie', [
        `token=; ${expired}`,
        `auth=; ${expired}`,
    ]);
};

const rejectUnauthenticated = (req, res) => {
    setNoStoreHeaders(res);
    clearUserSessionCookies(req, res);

    const urlPath = String(req.originalUrl || req.path || '');
    const isApiRequest =
        urlPath.startsWith('/api/') ||
        req.path.startsWith('/api/') ||
        req.xhr ||
        (String(req.headers.accept || '').includes('application/json') && !String(req.headers.accept || '').includes('text/html'));

    if (isApiRequest) {
        return res.status(401).json({
            status: false,
            message: 'Please log in to continue.',
            redirect: '/login',
        });
    }

    return res.redirect('/login');
};

export const hasValidUserSession = async (req) => {
    const auth = String(req.cookies?.auth || '').trim();
    if (!auth) return false;

    try {
        const [rows] = await connection.execute(
            'SELECT `token`, `status`, `veri` FROM `users` WHERE `token` = ? AND `veri` = 1 LIMIT 1',
            [auth]
        );
        const user = rows?.[0];
        if (!user || !user.token) return false;
        return (
            String(user.token) === auth &&
            Number(user.status) === 1 &&
            Number(user.veri) === 1
        );
    } catch {
        return false;
    }
};

const middlewareController = async (req, res, next) => {
    setNoStoreHeaders(res);

    const auth = String(req.cookies?.auth || '').trim();
    if (!auth) {
        return rejectUnauthenticated(req, res);
    }

    try {
        const [rows] = await connection.execute(
            'SELECT `token`, `status`, `veri` FROM `users` WHERE `token` = ? AND `veri` = 1 LIMIT 1',
            [auth]
        );
        const user = rows?.[0];
        if (
            user &&
            user.token &&
            String(user.token) === auth &&
            Number(user.status) === 1 &&
            Number(user.veri) === 1
        ) {
            return next();
        }
        return rejectUnauthenticated(req, res);
    } catch {
        return rejectUnauthenticated(req, res);
    }
};

export default middlewareController;
