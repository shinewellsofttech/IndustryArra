import React from 'react';
import { FaThLarge, FaFileAlt, FaChartBar } from 'react-icons/fa';

// Master list of all documentation / setup menu items
const allDocumentationItems = [
    {
        title: 'SHIPMENT MASTER',
        to: 'ContainerMaster',
    },
    {
        title: 'MODULE MASTER',
        to: 'ModuleMaster',
    },
    {
        title: 'USER MASTER',
        to: 'UserMasterCrud',
    },
    {
        title: 'USER ROLE',
        to: 'UserRole',
    },
    {
        title: 'PERMISSION MATRIX',
        to: 'PermissionMatrix',
    },
    {
        title: 'CATEGORYMASTER',
        to: 'CategoryMaster',
    },
    {
        title: 'ITEMMASTER',
        to: 'ItemMaster',
    },
    {
        title: 'COMPONENTMASTER',
        to: 'componentMaster',
    },
    {
        title: 'CARDMASTER',
        to: 'CardMaster',
    },
    {
        title: 'JOB CARD',
        to: 'JobCardForm',
    },
    {
        title: 'WOOD ISSUE',
        to: 'AddWoodIssue',
    },
    {
        title: 'MACHINE MASTER',
        to: 'MachineMaster',
    },
    {
        title: 'DEPARTMENT MASTER',
        to: 'DepartmentMaster',
    },
    {
        title: 'SHIFT MASTER',
        to: 'ShiftMaster',
    },
    {
        title: 'CREATE AL SLIP',
        to: 'AddALSlip',
    },
    {
        title: 'AL SLIP',
        to: 'ALSlip',
    },
    {
        title: 'ADD OTHER SLIP',
        to: 'AddOtherSlip',
    },
    {
        title: 'GLOBAL OPTIONS',
        to: 'GlobalOptions',
    }
];

// Master list of all reporting menu items grouped cleanly into subsections
const allReportingItems = [
    {
        title: 'FLOOR SCANNERS & LIVE FLOW',
        to: '#',
        hasMenu: true,
        content: [
            {
                title: 'SCANNER REPORTING',
                to: 'QRScanner',
            },
            {
                title: 'WOOD ISSUE SCANNER',
                to: 'WoodIssueScanner',
            },
            {
                title: 'MACHINE FLOW & BLINK MONITOR',
                to: 'MachineFlowMonitor',
            }
        ]
    },
    {
        title: 'REPORTING ENTRY (INTAKE)',
        to: '#',
        hasMenu: true,
        content: [
            {
                title: 'NEW REPORTING ENTRY',
                to: 'ReportingEntrySystem',
            },
            {
                title: 'SHIPMENT ENTRY SYSTEM',
                to: 'ContainerEntrySystem',
            },
            {
                title: 'MANUAL REPORT ENTRY',
                to: 'ManualReportEntry',
            }
        ]
    },
    {
        title: 'SHIPMENT & SHOW ANALYTICS',
        to: '#',
        hasMenu: true,
        content: [
            {
                title: 'NEW REPORTING SHOW',
                to: 'ReportingShowSystem',
            },
            {
                title: 'SHIPMENT REPORT',
                to: 'ContainerEntryReport',
            },
            {
                title: 'CONTAINER COMPARISON (PLAN vs ACTUAL)',
                to: 'ContainerComparisonReport',
            },
            {
                title: 'CONTAINER TRACK REPORT',
                to: 'Report_ContainerWise',
            },
            {
                title: 'SHIPMENT MASTER REPORT',
                to: 'ContainerMasterReport',
            }
        ]
    },
    {
        title: 'MACHINE, COMPONENT & STUDIO',
        to: '#',
        hasMenu: true,
        content: [
            {
                title: 'MACHINE DELAY DASHBOARD',
                to: 'MachineDelayDashboard',
            },
            {
                title: 'MACHINE RUNNING STATUS',
                to: 'MachineRunningStatusReport',
            },
            {
                title: 'MACHINE SWITCH REPORT',
                to: 'MachineSwitchReport',
            },
            {
                title: 'ACTIVE JOB CARDS',
                to: 'ActiveJobCards',
            },
            {
                title: 'ITEM MACHINING TIME',
                to: 'ItemMachiningTimeReport',
            },
            {
                title: 'WOOD COMPONENT REPORT',
                to: 'WoodComponentReport',
            },
            {
                title: 'MACHINE COMPONENT REPORT',
                to: 'MachineComponentMapReport',
            },
            {
                title: 'CLOSING REPORT',
                to: 'ClosingReport',
            },
            {
                title: 'ITEM SUMMARY',
                to: 'TotalItemSummary',
            },
            {
                title: '⚡ REPORT BUILDER STUDIO',
                to: 'ReportBuilder',
            }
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
            title: 'DASHBOARD',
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
            title: 'DOCUMENTATION',
            classsChange: 'mm-collapse',
            iconStyle: <FaFileAlt />,
            customClass: 'section-header-menu',
            content: filteredDocumentation
        }] : []),
        ...(filteredReporting.length > 0 ? [{
            title: 'REPORTING',
            classsChange: 'mm-collapse',
            iconStyle: <FaChartBar />,
            customClass: 'section-header-menu',
            content: filteredReporting
        }] : []),
        ...(customReportsItems.length > 0 ? [{
            title: '📂 CUSTOM & SAVED REPORTS',
            classsChange: 'mm-collapse',
            iconStyle: <FaFileAlt />,
            customClass: 'section-header-menu',
            content: customReportsItems
        }] : [])
    ];
};

export const MenuList = getMenuList;