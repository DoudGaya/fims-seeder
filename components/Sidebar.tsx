'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, useEffect } from 'react';
import { 
  HomeIcon, 
  DocumentTextIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloudArrowUpIcon
} from '@heroicons/react/24/outline';

const navigation = [
  { name: 'Dashboard', href: '/', icon: HomeIcon },
  { name: 'Seeder', href: '/seeder', icon: CloudArrowUpIcon }, // Placeholder, maybe just link to home for now
  { name: 'Logs', href: '/logs', icon: DocumentTextIcon }, // Placeholder
];

export default function Sidebar() {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);

  // Load sidebar collapsed state from localStorage
  useEffect(() => {
    const isCollapsed = localStorage.getItem('sidebarCollapsed') === 'true';
    setCollapsed(isCollapsed);
  }, []);

  const toggleSidebar = () => {
    const newState = !collapsed;
    setCollapsed(newState);
    localStorage.setItem('sidebarCollapsed', newState.toString());
  };

  return (
    <div className={`hidden md:flex md:flex-shrink-0 transition-all duration-300 ${
      collapsed ? 'md:w-20' : 'md:w-64'
    }`}>
      <div className="flex flex-col p-2 w-full h-full">
        <div className="flex flex-col h-full flex-1 bg-white rounded-lg border-r border-gray-200 p-2 shadow-sm">
          {/* Logo and collapse button */}
          <div className={`flex items-center justify-between flex-shrink-0 p-1 rounded-lg bg-gray-200 border-gray-200 mb-5`}>
            <div className="flex items-center overflow-hidden">
              {!collapsed && (
                <div className="ml-3 font-bold text-blue-950 text-lg whitespace-nowrap">
                  FIMS Seeder
                </div>
              )}
            </div>
            <button
              onClick={toggleSidebar}
              className="p-2 rounded-lg text-gray-500 hover:text-gray-700 bg-gray-100 hover:bg-white transition-colors duration-200"
            >
              {collapsed ? (
                <ChevronRightIcon className="h-5 w-5" />
              ) : (
                <ChevronLeftIcon className="h-5 w-5" />
              )}
            </button>
          </div>

          {/* Navigation */}
          <nav className="flex-1 space-y-1 overflow-y-auto">
            {navigation.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  className={`${
                    isActive
                      ? 'bg-blue-950/10 text-black rounded-lg'
                      : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                  } group flex items-center px-3 py-2.5 text-sm font-medium transition-all duration-200 ${
                    collapsed ? 'justify-center' : ''
                  }`}
                  title={collapsed ? item.name : ''}
                >
                  <item.icon
                    className={`${
                      isActive ? 'text-black' : 'text-gray-400 group-hover:text-gray-500'
                    } flex-shrink-0 h-5 w-5 ${collapsed ? '' : 'mr-3'}`}
                  />
                  {!collapsed && <span>{item.name}</span>}
                </Link>
              );
            })}
          </nav>
        </div>
      </div>
    </div>
  );
}
