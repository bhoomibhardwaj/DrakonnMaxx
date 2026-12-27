import express from 'express';
import accountController from '../controllers/accountController.js';
import homeController from '../controllers/homeController.js';
import winGoController from '../controllers/winGoController.js';
import userController from '../controllers/userController.js';
import middlewareController, { hasValidUserSession } from '../controllers/middlewareController.js';
import adminController from '../controllers/admin.js';
import dailyController from '../controllers/dailyController.js';
import k5Controller from '../controllers/k5Controller.js';
import k3Controller from '../controllers/k3Controller.js';
import paymentController from '../controllers/paymentController.js';
import gameAccessController from '../controllers/gameAccessController.js';
import * as platformController from '../controllers/platformController.js';

let router = express.Router();

const initWebRouter = (app) => {
    // page account
    router.get('/keFuMenu', accountController.keFuMenu);
    router.get('/login', accountController.loginPage);
    router.get('/register', accountController.registerPage);
    router.get('/forgot', accountController.forgotPage);
    router.get('/logout', accountController.logout);
    router.post('/logout', accountController.logout);
    router.post('/api/webapi/logout', accountController.logout);
    router.post('/api/sent/otp/verify', accountController.verifyCode);
    router.post('/api/sent/otp/verify/reset', accountController.verifyCodePass);
    router.post('/api/resetPasword', accountController.forGotPassword);

    // portal selector first screen (Login / Register mandatory before entering app)
    router.get('/', async (req, res) => {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        if (await hasValidUserSession(req)) {
            return res.redirect('/home');
        }
        return res.render('portal/index.ejs');
    });
    router.get('/firebase-applet-config.json', platformController.firebaseConfigEndpoint);
    router.get('/home', middlewareController, homeController.homePage);

    router.get('/checkIn', middlewareController, homeController.checkInPage);
    router.get('/checkDes', middlewareController, homeController.checkDes);
    router.get('/checkRecord', middlewareController, homeController.checkRecord);
    router.get('/wallet/transfer', middlewareController, homeController.transfer);

    router.get('/promotion', middlewareController, homeController.promotionPage);
    router.get('/promotion/myTeam', middlewareController, homeController.promotionmyTeamPage);
    router.get('/promotion/promotionDes', middlewareController, homeController.promotionDesPage);
    router.get('/promotion/tutorial', middlewareController, homeController.tutorialPage);
    router.get('/promotion/bonusrecord', middlewareController, homeController.bonusRecordPage);

    router.get('/wallet', middlewareController, homeController.walletPage);
    router.get('/wallet/recharge', middlewareController, homeController.rechargePage);
    router.get('/wallet/withdrawal', middlewareController, homeController.withdrawalPage);
    router.get('/wallet/rechargerecord', middlewareController, homeController.rechargerecordPage);
    router.get('/wallet/withdrawalrecord', middlewareController, homeController.withdrawalrecordPage);
    router.get('/wallet/addBank', middlewareController, homeController.addBank);

    router.get('/wallet/paynow/manual_upi', middlewareController, paymentController.initiateManualUPIPayment);
    router.get('/wallet/paynow/manual_usdt', middlewareController, paymentController.initiateManualUSDTPayment);
    router.post('/wallet/paynow/manual_upi_request', middlewareController, paymentController.addManualUPIPaymentRequest);
    router.post('/wallet/paynow/manual_usdt_request', middlewareController, paymentController.addManualUSDTPaymentRequest);
    router.post('/wallet/paynow/wowpay', middlewareController, paymentController.initiateWowPayPayment);
    router.post('/wallet/verify/wowpay', middlewareController, paymentController.verifyWowPayPayment);
    router.get('/wallet/verify/wowpay', middlewareController, paymentController.verifyWowPayPayment);
    router.post('/wallet/paynow/upi', middlewareController, paymentController.initiateUPIPayment);
    router.get('/wallet/verify/upi', middlewareController, paymentController.verifyUPIPayment);

    router.get('/mian', middlewareController, homeController.mianPage);

    router.get('/recordsalary', middlewareController, homeController.recordsalary);
    router.get('/getrecord', middlewareController, homeController.getSalaryRecord);
    router.get('/about', middlewareController, homeController.aboutPage);
    router.get('/redenvelopes', middlewareController, homeController.redenvelopes);
    router.get('/mian/forgot', middlewareController, homeController.forgot);
    router.get('/newtutorial', middlewareController, homeController.newtutorial);
    router.get('/about/privacyPolicy', middlewareController, homeController.privacyPolicy);
    router.get('/about/riskAgreement', middlewareController, homeController.riskAgreement);

    router.get('/myProfile', middlewareController, homeController.myProfilePage);
    router.get('/myProfile/email', middlewareController, accountController.changeEmailPage);



    // BET wingo
    router.get('/win', middlewareController, gameAccessController.requireEnabledPage, winGoController.winGoPage);
    router.get('/win/3', middlewareController, gameAccessController.requireEnabledPage, winGoController.winGoPage3);
    router.get('/win/5', middlewareController, gameAccessController.requireEnabledPage, winGoController.winGoPage5);
    router.get('/win/10', middlewareController, gameAccessController.requireEnabledPage, winGoController.winGoPage10);

    // BET K5D
    router.get('/5d', middlewareController, gameAccessController.requireEnabledPage, k5Controller.K5DPage);
    router.post('/api/webapi/action/5d/join', middlewareController, gameAccessController.requireEnabledBet, k5Controller.betK5D); // register
    router.post('/api/webapi/5d/GetNoaverageEmerdList', middlewareController, k5Controller.listOrderOld); // register
    router.post('/api/webapi/5d/GetMyEmerdList', middlewareController, k5Controller.GetMyEmerdList); // register

    // BET K3
    router.get('/k3', middlewareController, gameAccessController.requireEnabledPage, k3Controller.K3Page);

    router.post('/api/webapi/action/k3/join', middlewareController, gameAccessController.requireEnabledBet, k3Controller.betK3); // register
    router.post('/api/webapi/k3/GetNoaverageEmerdList', middlewareController, k3Controller.listOrderOld); // register
    router.post('/api/webapi/k3/GetMyEmerdList', middlewareController, k3Controller.GetMyEmerdList); // register


    // login | register 
    router.post('/api/webapi/login', accountController.login); // login
    router.post('/api/webapi/register', accountController.register); // register
    router.get('/aviator', middlewareController, userController.aviator);
    router.get('/api/webapi/GetUserInfo', middlewareController, userController.userInfo); // get info account
    router.put('/api/webapi/change/userInfo', middlewareController, userController.changeUser); // get info account
    router.put('/api/webapi/change/pass', middlewareController, userController.changePassword); // get info account
    router.put('/api/webapi/set/email', middlewareController, accountController.setInitialEmail);
    router.put('/api/webapi/change/email', middlewareController, accountController.changeEmail);

    // bet wingo
    router.get('/api/webapi/games/status', gameAccessController.status);
    router.post('/api/webapi/action/join', middlewareController, gameAccessController.requireEnabledBet, winGoController.betWinGo); // register
    router.post('/api/webapi/GetNoaverageEmerdList', middlewareController, winGoController.listOrderOld); // register
    router.post('/api/webapi/GetMyEmerdList', middlewareController, winGoController.GetMyEmerdList); // register


    // promotion
    router.post('/api/webapi/promotion', middlewareController, userController.promotion); // register
    router.post('/api/webapi/checkIn', middlewareController, userController.checkInHandling); // register
    router.post('/api/webapi/check/Info', middlewareController, userController.infoUserBank); // register
    router.post('/api/webapi/addBank', middlewareController, userController.addBank); // register
    router.post('/api/webapi/otp', middlewareController, userController.verifyCode); // register
    router.post('/api/webapi/use/redenvelope', middlewareController, userController.useRedenvelope); // register

    // wallet
    router.post('/api/webapi/recharge', middlewareController, userController.recharge);
    router.post('/api/webapi/cancel_recharge', middlewareController, userController.cancelRecharge); // register
    router.post('/wowpay/create', middlewareController, userController.wowpay);
    router.post('/api/webapi/confirm_recharge', middlewareController, userController.confirmRecharge);
    router.get('/api/webapi/myTeam', middlewareController, userController.listMyTeam); // register
    router.get('/api/webapi/promotion/history', middlewareController, userController.listPromotionHistory);
    router.get('/api/webapi/promotion/meta', middlewareController, userController.getPromotionMeta);
    router.get('/api/webapi/promotion/direct', middlewareController, userController.listDirectReferrals);
    router.get('/api/webapi/recharge/list', middlewareController, userController.listRecharge); // register
    router.get('/api/webapi/withdraw/list', middlewareController, userController.listWithdraw); // register
    router.post('/api/webapi/recharge/check', middlewareController, userController.recharge2); // register
    router.post('/api/webapi/withdrawal', middlewareController, userController.withdrawal3); // register
    router.post('/api/webapi/callback_bank', middlewareController, userController.callback_bank); // register
    router.post('/api/webapi/recharge/update', middlewareController, userController.updateRecharge); // update recharge
    router.post('/api/webapi/transfer', middlewareController, userController.transfer); // register
    router.get('/api/webapi/transfer_history', middlewareController, userController.transferHistory); //
    router.get('/api/webapi/fd/summary', middlewareController, userController.fixedDepositSummary);
    router.post('/api/webapi/fd/create', middlewareController, userController.createFixedDeposit);
    router.post('/api/webapi/fd/withdraw', middlewareController, userController.withdrawFixedDeposit);
    router.get('/api/webapi/confirm_recharge_usdt', middlewareController, userController.confirmUSDTRecharge); //
    router.post('/api/webapi/confirm_recharge_usdt', middlewareController, userController.confirmUSDTRecharge); //

    router.post('/api/webapi/search', middlewareController, userController.search); // register


    // daily
    router.get('/manager/index', dailyController.middlewareDailyController, dailyController.dailyPage);
    router.get('/manager/listRecharge', dailyController.middlewareDailyController, dailyController.listRecharge);
    router.get('/manager/listWithdraw', dailyController.middlewareDailyController, dailyController.listWithdraw);
    router.get('/manager/members', dailyController.middlewareDailyController, dailyController.listMeber);
    router.get('/manager/profileMember', dailyController.middlewareDailyController, dailyController.profileMember);
    router.get('/manager/settings', dailyController.middlewareDailyController, dailyController.settingPage);
    router.get('/manager/gifts', dailyController.middlewareDailyController, dailyController.giftPage);
    router.get('/manager/support', dailyController.middlewareDailyController, dailyController.support);
    router.get('/manager/member/info/:phone', dailyController.middlewareDailyController, dailyController.pageInfo);

    router.post('/manager/member/info/:phone', dailyController.middlewareDailyController, dailyController.userInfo);
    router.post('/manager/member/listRecharge/:phone', dailyController.middlewareDailyController, dailyController.listRechargeMem);
    router.post('/manager/member/listWithdraw/:phone', dailyController.middlewareDailyController, dailyController.listWithdrawMem);
    router.post('/manager/member/redenvelope/:phone', dailyController.middlewareDailyController, dailyController.listRedenvelope);
    router.post('/manager/member/bet/:phone', dailyController.middlewareDailyController, dailyController.listBet);


    router.post('/manager/settings/list', dailyController.middlewareDailyController, dailyController.settings);
    router.post('/manager/createBonus', dailyController.middlewareDailyController, dailyController.createBonus);
    router.post('/manager/listRedenvelops', dailyController.middlewareDailyController, dailyController.listRedenvelops);

    router.post('/manager/listRecharge', dailyController.middlewareDailyController, dailyController.listRechargeP);
    router.post('/manager/listWithdraw', dailyController.middlewareDailyController, dailyController.listWithdrawP);

    router.post('/api/webapi/statistical', dailyController.middlewareDailyController, dailyController.statistical);
    router.post('/manager/infoCtv', dailyController.middlewareDailyController, dailyController.infoCtv); // get info account
    router.post('/manager/infoCtv/select', dailyController.middlewareDailyController, dailyController.infoCtv2); // get info account
    router.post('/api/webapi/manager/listMember', dailyController.middlewareDailyController, dailyController.listMember); // get info account

    router.post('/api/webapi/manager/buff', dailyController.middlewareDailyController, dailyController.buffMoney); // get info account


    // user notifications & support (authenticated members only)
    router.get('/notifications', middlewareController, platformController.userNotificationsPage);
    router.get('/support', middlewareController, platformController.userSupportPage);
    router.get('/api/notifications', middlewareController, platformController.apiUserNotifications);
    router.post('/api/notifications/read-all', middlewareController, platformController.apiUserMarkAllRead);
    router.post('/api/notifications/:id/read', middlewareController, platformController.apiUserMarkNotificationRead);
    router.delete('/api/notifications/:id', middlewareController, platformController.apiUserDismissNotification);
    router.get('/api/promotions/active', middlewareController, platformController.apiPublicPromotions);
    router.get('/api/support/tickets', middlewareController, platformController.apiUserListTickets);
    router.post('/api/support/tickets', middlewareController, platformController.apiUserCreateTicket);
    router.get('/api/support/tickets/:id', middlewareController, platformController.apiUserTicketDetail);
    router.post('/api/support/tickets/:id/reply', middlewareController, platformController.apiUserReplyTicket);

    // admin authentication (separate portal login)
    router.get('/admin/login', platformController.adminLoginPage);
    router.get('/admin/logout', platformController.adminLogout);
    router.post('/admin/logout', platformController.adminLogout);
    router.get('/api/admin/auth/status', platformController.adminAuthStatus);
    router.post('/api/admin/auth/setup', platformController.adminSetupSubmit);
    router.post('/api/admin/auth/login', platformController.adminLoginSubmit);
    router.post('/api/admin/auth/firebase', platformController.adminFirebaseLoginSubmit);
    router.post('/api/admin/auth/logout', platformController.adminLogout);

    // admin portal pages
    router.get('/admin', adminController.middlewareAdminController, adminController.dashboardPage);
    router.get('/admin/dashboard', adminController.middlewareAdminController, adminController.dashboardPage);
    router.get('/admin/notifications', adminController.middlewareAdminController, platformController.adminNotificationsPage);
    router.get('/admin/transactions', adminController.middlewareAdminController, platformController.adminTransactionsPage);
    router.get('/admin/games', adminController.middlewareAdminController, platformController.adminGamesPage);
    router.get('/admin/promotions', adminController.middlewareAdminController, platformController.adminPromotionsPage);
    router.get('/admin/referrals', adminController.middlewareAdminController, platformController.adminReferralsPage);
    router.get('/admin/support', adminController.middlewareAdminController, platformController.adminSupportPage);
    router.get('/admin/logs', adminController.middlewareAdminController, platformController.adminLogsPage);
    router.get('/admin/reports', adminController.middlewareAdminController, platformController.adminReportsPage);
    router.get('/api/admin/reports/data', adminController.middlewareAdminController, platformController.apiAdminReportsData);
    router.post('/api/admin/reports/send', adminController.middlewareAdminController, platformController.apiAdminSendReport);
    router.get('/api/admin/reports/export', adminController.middlewareAdminController, platformController.apiAdminExportReportsCsv);

    // admin portal extended APIs
    router.get('/api/admin/summary', adminController.middlewareAdminController, platformController.apiAdminDashboardSummary);
    router.get('/api/admin/notifications', adminController.middlewareAdminController, platformController.apiAdminNotificationsList);
    router.post('/api/admin/notifications', adminController.middlewareAdminController, platformController.apiAdminCreateNotification);
    router.put('/api/admin/notifications/templates/:id', adminController.middlewareAdminController, platformController.apiAdminUpdateTemplate);
    router.put('/api/admin/notifications/categories/:code', adminController.middlewareAdminController, platformController.apiAdminToggleCategory);
    router.get('/api/admin/promotions', adminController.middlewareAdminController, platformController.apiAdminListPromotions);
    router.post('/api/admin/promotions', adminController.middlewareAdminController, platformController.apiAdminCreatePromotion);
    router.put('/api/admin/promotions/:id/status', adminController.middlewareAdminController, platformController.apiAdminTogglePromotion);
    router.get('/api/admin/support/tickets', adminController.middlewareAdminController, platformController.apiAdminListTickets);
    router.get('/api/admin/support/tickets/:id', adminController.middlewareAdminController, platformController.apiAdminTicketDetail);
    router.post('/api/admin/support/tickets/:id/reply', adminController.middlewareAdminController, platformController.apiAdminReplyTicket);
    router.put('/api/admin/support/tickets/:id/status', adminController.middlewareAdminController, platformController.apiAdminTicketStatus);
    router.get('/api/admin/logs', adminController.middlewareAdminController, platformController.apiAdminAuditLogs);
    router.get('/api/admin/transactions', adminController.middlewareAdminController, platformController.apiAdminTransactions);
    router.get('/api/admin/referrals', adminController.middlewareAdminController, platformController.apiAdminReferrals);
    router.get('/api/admin/games/overview', adminController.middlewareAdminController, platformController.apiAdminGamesOverview);
    router.post('/api/admin/profile/password', adminController.middlewareAdminController, platformController.adminUpdatePassword);

    router.get('/admin-page', adminController.middlewareAdminController, adminController.adminPage);
    router.get('/admin/manager/index', adminController.middlewareAdminController, adminController.adminPage); // get info account
    router.get('/admin/manager/index/3', adminController.middlewareAdminController, adminController.adminPage3); // get info account
    router.get('/admin/manager/index/5', adminController.middlewareAdminController, adminController.adminPage5); // get info account
    router.get('/admin/manager/index/10', adminController.middlewareAdminController, adminController.adminPage10); // get info account
    router.get('/api/getPhone/:invite', adminController.getPhoneByInvite); //get phone of referral member
    router.get('/api/getUserCount/:code', adminController.getUserByCode); //get user count of code member
    router.get('/api/referredUsers/:code', adminController.getReferredUsers);

    router.get('/admin/manager/5d', adminController.middlewareAdminController, adminController.adminPage5d); // get info account
    router.get('/admin/manager/k3', adminController.middlewareAdminController, adminController.adminPageK3); // get info account


    router.get('/admin/manager/members', adminController.middlewareAdminController, adminController.membersPage); // get info account
    router.get('/admin/manager/createBonus', adminController.middlewareAdminController, adminController.giftPage); // get info account
    router.get('/admin/manager/ctv', adminController.middlewareAdminController, adminController.ctvPage); // get info account
    router.get('/admin/manager/ctv/profile/:phone', adminController.middlewareAdminController, adminController.ctvProfilePage); // get info account

    router.get('/admin/manager/settings', adminController.middlewareAdminController, adminController.settings); // get info account
    router.get('/admin/manager/listRedenvelops', adminController.middlewareAdminController, adminController.listRedenvelops); // get info account
    router.post('/admin/manager/infoCtv', adminController.middlewareAdminController, adminController.infoCtv); // get info account
    router.post('/admin/manager/infoCtv/select', adminController.middlewareAdminController, adminController.infoCtv2); // get info account
    router.post('/admin/manager/settings/bank', adminController.middlewareAdminController, adminController.settingBank); // get info account
    router.post('/admin/manager/settings/cskh', adminController.middlewareAdminController, adminController.settingCskh); // get info account
    router.post('/admin/manager/settings/buff', adminController.middlewareAdminController, adminController.settingbuff); // get info account
    router.post('/admin/manager/create/ctv', adminController.middlewareAdminController, adminController.register); // get info account
    router.post('/admin/manager/settings/get', adminController.middlewareAdminController, adminController.settingGet); // get info account
    router.post('/admin/manager/createBonus', adminController.middlewareAdminController, adminController.createBonus); // get info account

    router.post('/admin/member/listRecharge/:phone', adminController.middlewareAdminController, adminController.listRechargeMem);
    router.post('/admin/member/listWithdraw/:phone', adminController.middlewareAdminController, adminController.listWithdrawMem);
    router.post('/admin/member/redenvelope/:phone', adminController.middlewareAdminController, adminController.listRedenvelope);
    router.post('/admin/member/bet/:phone', adminController.middlewareAdminController, adminController.listBet);


    router.get('/admin/manager/recharge', adminController.middlewareAdminController, adminController.rechargePage); // get info account
    router.get('/admin/manager/withdraw', adminController.middlewareAdminController, adminController.withdraw); // get info account
    // router.get('/admin/manager/level', adminController.middlewareAdminController, adminController.level); // get info account
    router.get('/admin/manager/levelSetting', adminController.middlewareAdminController, adminController.levelSetting);
    router.get('/admin/manager/CreatedSalaryRecord', adminController.middlewareAdminController, adminController.CreatedSalaryRecord);
    router.get('/admin/manager/rechargeRecord', adminController.middlewareAdminController, adminController.rechargeRecord); // get info account
    router.get('/admin/manager/withdrawRecord', adminController.middlewareAdminController, adminController.withdrawRecord); // get info account
    router.get('/admin/manager/copyGamingCommissions', adminController.middlewareAdminController, adminController.copyGamingCommissions);
    router.get('/admin/manager/statistical', adminController.middlewareAdminController, adminController.statistical); // get info account
    router.get('/admin/member/info/:id', adminController.middlewareAdminController, adminController.infoMember);
    router.get('/api/webapi/admin/getLevelInfo', adminController.middlewareAdminController, adminController.getLevelInfo);
    router.get('/api/webapi/admin/getSalary', adminController.middlewareAdminController, adminController.getSalary);

    router.post('/api/webapi/admin/updateLevel', adminController.middlewareAdminController, adminController.updateLevel); // get info account
    router.post('/api/webapi/admin/CreatedSalary', adminController.middlewareAdminController, adminController.CreatedSalary); // get info account
    router.post('/api/webapi/admin/listMember', adminController.middlewareAdminController, adminController.listMember); // get info account
    router.post('/api/webapi/admin/listctv', adminController.middlewareAdminController, adminController.listCTV); // get info account
    router.post('/api/webapi/admin/withdraw', adminController.middlewareAdminController, adminController.handlWithdraw); // get info account
    router.post('/api/webapi/admin/recharge', adminController.middlewareAdminController, adminController.recharge); // get info account
    router.post('/api/webapi/admin/rechargeDuyet', adminController.middlewareAdminController, adminController.rechargeDuyet); // get info account
    router.post('/api/webapi/admin/member/info', adminController.middlewareAdminController, adminController.userInfo); // get info account
    router.post('/api/webapi/admin/statistical', adminController.middlewareAdminController, adminController.statistical2); // get info account

    router.post('/api/webapi/admin/banned', adminController.middlewareAdminController, adminController.banned); // get info account


    router.post('/api/webapi/admin/totalJoin', adminController.middlewareAdminController, adminController.totalJoin); // get info account
    router.post('/api/webapi/admin/change', adminController.middlewareAdminController, adminController.changeAdmin); // get info account
    router.post('/api/webapi/admin/profileUser', adminController.middlewareAdminController, adminController.profileUser); // get info account
    router.post('/api/webapi/admin/games/status', adminController.middlewareAdminController, gameAccessController.updateStatus);

    // admin 5d 
    router.post('/api/webapi/admin/5d/listOrders', adminController.middlewareAdminController, adminController.listOrderOld); // get info account
    router.post('/api/webapi/admin/k3/listOrders', adminController.middlewareAdminController, adminController.listOrderOldK3); // get info account
    router.post('/api/webapi/admin/5d/editResult', adminController.middlewareAdminController, adminController.editResult); // get info account
    router.post('/api/webapi/admin/k3/editResult', adminController.middlewareAdminController, adminController.editResult2); // get info account

    return app.use('/', router);
}

export default {
    initWebRouter,
};
