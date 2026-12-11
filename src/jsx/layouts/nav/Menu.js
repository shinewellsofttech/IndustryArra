import React from 'react';
import { FaThLarge, FaFileAlt, FaChartBar } from 'react-icons/fa';

// Master list of all documentation / setup menu items
const allDocumentationItems = [
    { title: 'SHIPMENT MASTER', titleKey: 'ContainerMaster', to: 'ContainerMaster' },
    { title: 'MODULE MASTER', titleKey: 'ModuleMaster', to: 'ModuleMaster' },
    { title: 'USER MASTER', titleKey: 'UserMasterCrud', to: 'UserMasterCrud' },
    { title: 'USER ROLE', titleKey: 'UserRole', to: 'UserRole' },
    { title: 'PERMISSION MATRIX', titleKey: 'PermissionMatrix', to: 'PermissionMatrix' },
    { title: 'CATEGORYMASTER', titleKey: 'CategoryMaster', to: 'CategoryMaster' },
    { title: 'ITEMMASTER', titleKey: 'ItemMaster', to: 'ItemMaster' },
    { title: 'COMPONENTMASTER', titleKey: 'componentMaster', to: 'componentMaster' },
    { title: 'CARDMASTER', titleKey: 'CardMaster', to: 'CardMaster' },
    { title: 'JOB CARD', titleKey: 'JobCardForm', to: 'JobCardForm' },
    { title: 'BREAK JOB CARD', titleKey: 'BreakJobCard', to: 'BreakJobCard' },
    { title: 'WOOD ISSUE', titleKey: 'AddWoodIssue', to: 'AddWoodIssue' },
    { title: 'MACHINE MASTER', titleKey: 'MachineMaster', to: 'MachineMaster' },
    { title: 'DEPARTMENT MASTER', titleKey: 'DepartmentMaster', to: 'DepartmentMaster' },
    { title: 'SHIFT MASTER', titleKey: 'ShiftMaster', to: 'ShiftMaster' },
    { title: 'CREATE AL SLIP', titleKey: 'AddALSlip', to: 'AddALSlip' },
    { title: 'AL SLIP', titleKey: 'ALSlip', to: 'ALSlip' },
    { title: 'ADD OTHER SLIP', titleKey: 'AddOtherSlip', to: 'AddOtherSlip' },
    { title: 'GLOBAL OPTIONS', titleKey: 'GlobalOptions', to: 'GlobalOptions' }
];

// Master list of all reporting menu items grouped cleanly into subsections
const allReportingItems = [
    {
        id: 'GRP_FLOOR_SCANNERS',
        title: 'FLOOR SCANNERS & LIVE FLOW',
        titleKey: 'GRP_FLOOR_SCANNERS',
        to: '#',
        hasMenu: true,
        content: [
            { title: 'SCANNER REPORTING', titleKey: 'QRScanner', to: 'QRScanner' },
            { title: 'WOOD ISSUE SCANNER', titleKey: 'WoodIssueScanner', to: 'WoodIssueScanner' },
            { title: 'MACHINE FLOW & BLINK MONITOR', titleKey: 'MachineFlowMonitor', to: 'MachineFlowMonitor' }
        ]
    },
    {
        id: 'GRP_REPORTING_ENTRY',
        title: 'REPORTING ENTRY (INTAKE)',
        titleKey: 'GRP_REPORTING_ENTRY',
        to: '#',
        hasMenu: true,
        content: [
            { title: 'NEW REPORTING ENTRY', titleKey: 'ReportingEntrySystem', to: 'ReportingEntrySystem' },
            { title: 'ASSEMBLY INTAKE', titleKey: 'AssemblyIntake', to: 'AssemblyIntake' },
            { title: 'SHIPMENT ENTRY SYSTEM', titleKey: 'ContainerEntrySystem', to: 'ContainerEntrySystem' },
            { title: 'MANUAL REPORT ENTRY', titleKey: 'ManualReportEntry', to: 'ManualReportEntry' }
        ]
    },
    {
        id: 'GRP_SHIPMENT_ANALYTICS',
        title: 'SHIPMENT & SHOW ANALYTICS',
        titleKey: 'GRP_SHIPMENT_ANALYTICS',
        to: '#',
        hasMenu: true,
        content: [
            { title: 'NEW REPORTING SHOW', titleKey: 'ReportingShowSystem', to: 'ReportingShowSystem' },
            { title: 'SHIPMENT REPORT', titleKey: 'ContainerEntryReport', to: 'ContainerEntryReport' },
            { title: 'CONTAINER COMPARISON (PLAN vs ACTUAL)', titleKey: 'ContainerComparisonReport', to: 'ContainerComparisonReport' },
            { title: 'CONTAINER TRACK REPORT', titleKey: 'Report_ContainerWise', to: 'Report_ContainerWise' },
            { title: 'SHIPMENT MASTER REPORT', titleKey: 'ContainerMasterReport', to: 'ContainerMasterReport' }
        ]
    },
    {
        id: 'GRP_MACHINE_STUDIO',
        title: 'MACHINE, COMPONENT & STUDIO',
        titleKey: 'GRP_MACHINE_STUDIO',
        to: '#',
        hasMenu: true,
        content: [
            { title: 'MACHINE DELAY DASHBOARD', titleKey: 'MachineDelayDashboard', to: 'MachineDelayDashboard' },
            { title: 'MACHINE RUNNING STATUS', titleKey: 'MachineRunningStatusReport', to: 'MachineRunningStatusReport' },
            { title: 'MACHINE SWITCH REPORT', titleKey: 'MachineSwitchReport', to: 'MachineSwitchReport' },
            { title: 'MACHINE JOB CARD STATUS', titleKey: 'MachineJobCardStatusReport', to: 'MachineJobCardStatusReport' },
            { title: 'ACTIVE JOB CARDS', titleKey: 'ActiveJobCards', to: 'ActiveJobCards' },
            { title: 'ITEM MACHINING TIME', titleKey: 'ItemMachiningTimeReport', to: 'ItemMachiningTimeReport' },
            { title: 'WOOD COMPONENT REPORT', titleKey: 'WoodComponentReport', to: 'WoodComponentReport' },
            { title: 'MACHINE COMPONENT REPORT', titleKey: 'MachineComponentMapReport', to: 'MachineComponentMapReport' },
            { title: 'CLOSING REPORT', titleKey: 'ClosingReport', to: 'ClosingReport' },
            { title: 'ITEM SUMMARY', titleKey: 'TotalItemSummary', to: 'TotalItemSummary' },
            { title: '⚡ REPORT BUILDER STUDIO', titleKey: 'ReportBuilder', to: 'ReportBuilder' }
        ]
    }
];

// Flatten nested menu groups into leaf items
const flattenMenuItems = (items = []) =>
    items.flatMap(item =>
        Array.isArray(item.content) && item.content.length > 0
            ? flattenMenuItems(item.content)
            : (item.to && item.to !== '#' ? [item] : [])
    );

// Get all unique menu items for the module sync and general uses
export const getAllUniqueMenuItems = () => {
    const all = [
        { title: 'DASHBOARD', to: 'dashboard' },
        ...flattenMenuItems(allDocumentationItems),
        ...flattenMenuItems(allReportingItems)
    ];
    const seen = new Set();
    return all.filter(item => {
        const path = item.to;
        if (!path || seen.has(path)) return false;
        seen.add(path);
        return true;
    });
};

// Helper to detect admin role / user
const isUserAdmin = (userData) => {
    if (!userData) return false;
    const role = userData.role || userData.roleId || userData.Role || userData.userType || userData.UserType;
    if (role === 1 || role === '1') return true;
    const name = (userData.userName || userData.username || userData.Name || '').toLowerCase();
    if (name === 'admin' || name === 'administrator') return true;
    const roleNames = (userData.roleNames || '').toLowerCase();
    if (roleNames.includes('admin')) return true;
    return false;
};

// Filter function based on role wise permission list (recursive for nested subsections)
const filterByPermissions = (menuList, permissions, isAdmin = false) => {
    if (isAdmin || !permissions || permissions.length === 0) {
        return menuList;
    }
    return menuList.reduce((acc, item) => {
        if (Array.isArray(item.content) && item.content.length > 0) {
            const filteredChildren = filterByPermissions(item.content, permissions, isAdmin);
            if (filteredChildren.length > 0) {
                acc.push({ ...item, content: filteredChildren });
            }
            return acc;
        }
        if (item.to === 'dashboard') {
            acc.push(item);
            return acc;
        }
        const itemPath = (item.to || '').toLowerCase().replace(/^\//, '');
        const perm = permissions.find(p => {
            const pPath = (p.ModulePath || p.Path || '').toLowerCase().replace(/^\//, '');
            return pPath === itemPath;
        });
        if (perm && !!perm.IsView) {
            acc.push(item);
        }
        return acc;
    }, []);
};

// Generate final menu list based on the user's rolewise permissions
export const getMenuList = () => {
    const userData = JSON.parse(localStorage.getItem('authUser'));
    const permissions = userData?.permissions || [];
    const isAdmin = isUserAdmin(userData);

    const baseMenu = [
        {
            id: 'DASHBOARD',
            title: 'DASHBOARD',
            titleKey: 'DASHBOARD',
            to: 'dashboard',
            iconStyle: <FaThLarge />,
        }
    ];

    const filteredDocumentation = filterByPermissions(allDocumentationItems, permissions, isAdmin);
    let filteredReporting = filterByPermissions(allReportingItems, permissions, isAdmin);
    if (!isAdmin) {
        const flatReporting = flattenMenuItems(filteredReporting);
        if (flatReporting.length > 0 && flatReporting.length <= 4) {
            filteredReporting = flatReporting;
        }
    }

    // Dynamic Saved Reports from Local Cache or Server
    let customReportsItems = [];
    try {
        const cached = localStorage.getItem('cachedMenuReports');
        if (cached) {
            const parsed = JSON.parse(cached);
            if (Array.isArray(parsed) && parsed.length > 0) {
                customReportsItems = parsed.map(r => ({
                    title: `⭐ ${(r.reportTitle || r.ReportTitle || 'Report')}`.toUpperCase(),
                    to: `CustomReport/${r.reportId || r.ReportId}`
                }));
            }
        }
    } catch {}

    return [
        ...baseMenu,
        ...(filteredDocumentation.length > 0 ? [{
            id: 'DOCUMENTATION',
            title: 'DOCUMENTATION',
            titleKey: 'DOCUMENTATION',
            classsChange: 'mm-collapse',
            iconStyle: <FaFileAlt />,
            customClass: 'section-header-menu',
            content: filteredDocumentation
        }] : []),
        ...(filteredReporting.length > 0 ? [{
            id: 'REPORTING',
            title: 'REPORTING',
            titleKey: 'REPORTING',
            classsChange: 'mm-collapse',
            iconStyle: <FaChartBar />,
            customClass: 'section-header-menu',
            content: filteredReporting
        }] : []),
        ...(customReportsItems.length > 0 ? [{
            id: 'CUSTOM_REPORTS',
            title: '📂 CUSTOM & SAVED REPORTS',
            titleKey: 'CUSTOM_REPORTS',
            classsChange: 'mm-collapse',
            iconStyle: <FaFileAlt />,
            customClass: 'section-header-menu',
            content: customReportsItems
        }] : [])
    ];
};

export const MenuList = getMenuList;