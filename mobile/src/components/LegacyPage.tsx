import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import type { MobileMarkupNode } from '../api';

type Fields = Record<string, string | string[]>;
type Props = {
  content: MobileMarkupNode[];
  path: string;
  fontScale: number;
  translated: boolean;
  onNavigate: (path: string) => void;
  onOpenExternal: (url: string) => void;
  onSubmit: (action: string, method: string, fields: Fields) => Promise<void>;
};

type RenderContext = {
  fields: Fields;
  setField: (name: string, value: string | string[]) => void;
  submit: () => void;
  onNavigate: (path: string) => void;
  onOpenExternal: (url: string) => void;
  fontScale: number;
  translated: boolean;
  compact: boolean;
};

export function LegacyPage({ content, path, fontScale, translated, onNavigate, onOpenExternal, onSubmit }: Props) {
  const { width } = useWindowDimensions();
  const [displayContent, setDisplayContent] = useState<MobileMarkupNode[]>(content);

  useEffect(() => {
    let cancelled = false;
    if (!translated) {
      setDisplayContent(content);
      return () => { cancelled = true; };
    }
    void translateMarkup(content).then((result) => {
      if (!cancelled) setDisplayContent(result);
    });
    return () => { cancelled = true; };
  }, [content, translated, path]);
  const compact = width < 680;
  const centralAdminDashboard = path.split('?')[0] === '/admin';
  // The Central Admin landing page is intentionally limited to its brand, greeting, and four action buttons.
  const visibleContent = centralAdminDashboard
    ? displayContent.slice(0, 1).map(removeDuplicateDashboardBrand).filter((node): node is MobileMarkupNode => node !== null)
    : displayContent;
  return (
    <ScrollView contentContainerStyle={[styles.content, compact && styles.contentCompact, centralAdminDashboard && styles.adminDashboardContent]} keyboardShouldPersistTaps="handled">
      {visibleContent.map((node, index) => (
        <PageNode
          key={`${path}-${index}`}
          node={node}
          fontScale={fontScale}
          onNavigate={onNavigate}
          onOpenExternal={onOpenExternal}
          onSubmit={onSubmit}
          translated={false}
          compact={compact}
        />
      ))}
    </ScrollView>
  );
}

const legacyPunjabiDictionary: Record<string, string> = {
                "Skip to main content": "ਮੁੱਖ ਸਮੱਗਰੀ 'ਤੇ ਜਾਓ",
                "Dashboard": "ਡੈਸ਼ਬੋਰਡ",
                "Manage Seva": "ਸੇਵਾ ਪ੍ਰਬੰਧਨ",
                "Manage Paath": "ਪਾਠ ਪ੍ਰਬੰਧਨ",
                "Manage Pantry": "ਪੈਂਟਰੀ ਪ੍ਰਬੰਧਨ",
                "Manage Events": "ਸਮਾਗਮ ਪ੍ਰਬੰਧਨ",
                "Activity Log": "ਗਤੀਵਿਧੀ ਲੌਗ",
                "My Calendar": "ਮੇਰਾ ਕੈਲੰਡਰ",
                "Community Impact": "ਭਾਈਚਾਰੇ 'ਤੇ ਪ੍ਰਭਾਵ",
                "Manage": "ਪ੍ਰਬੰਧਨ",
                "Community": "ਭਾਈਚਾਰਾ",
                "Explore": "ਵੇਖੋ",
                "Login": "ਲਾਗ ਇਨ",
                "Register": "ਰਜਿਸਟਰ ਕਰੋ",
                "Logout": "ਲਾਗ ਆਉਟ",
                "Create Account": "ਖਾਤਾ ਬਣਾਓ",
                "Seva Opportunities": "ਸੇਵਾ ਦੇ ਮੌਕੇ",
                "Seva": "ਸੇਵਾ",
                "Paath": "ਪਾਠ",
                "Pantry": "ਪੈਂਟਰੀ",
                "Events": "ਸਮਾਗਮ",
                "Profile": "ਪ੍ਰੋਫ਼ਾਈਲ",
                "Notifications": "ਸੂਚਨਾਵਾਂ",
                "Search": "ਖੋਜੋ",
                "Filter": "ਫਿਲਟਰ",
                "Submit": "ਜਮ੍ਹਾਂ ਕਰੋ",
                "Save": "ਸੇਵ ਕਰੋ",
                "Cancel": "ਰੱਦ ਕਰੋ",
                "Close": "ਬੰਦ ਕਰੋ",
                "Back": "ਪਿੱਛੇ",
                "Next": "ਅੱਗੇ",
                "Edit": "ਸੋਧੋ",
                "Delete": "ਮਿਟਾਓ",
                "View": "ਵੇਖੋ",
                "Details": "ਵੇਰਵੇ",
                "Description": "ਵੇਰਵਾ",
                "Date": "ਤਾਰੀਖ",
                "Time": "ਸਮਾਂ",
                "Location": "ਸਥਾਨ",
                "Status": "ਸਥਿਤੀ",
                "Open": "ਖੁੱਲ੍ਹਾ",
                "Closed": "ਬੰਦ",
                "Hours": "ਘੰਟੇ",
                "Approved Hours": "ਮਨਜ਼ੂਰ ਕੀਤੇ ਘੰਟੇ",
                "Volunteer": "ਵਲੰਟੀਅਰ",
                "Sign Up": "ਸਾਈਨ ਅੱਪ ਕਰੋ",
                "Sign-ups": "ਸਾਈਨ-ਅੱਪ",
                "Check In": "ਚੈੱਕ ਇਨ",
                "Check Out": "ਚੈੱਕ ਆਉਟ",
                "Certificates": "ਸਰਟੀਫਿਕੇਟ",
                "My Seva": "ਮੇਰੀ ਸੇਵਾ",
                "Student": "ਵਿਦਿਆਰਥੀ",
                "Admin": "ਐਡਮਿਨ",
                "Name": "ਨਾਮ",
                "Email": "ਈਮੇਲ",
                "Password": "ਪਾਸਵਰਡ",
                "Phone": "ਫ਼ੋਨ",
                "Welcome": "ਜੀ ਆਇਆਂ ਨੂੰ",
                "Loading…": "ਲੋਡ ਹੋ ਰਿਹਾ ਹੈ…",
                "Loading...": "ਲੋਡ ਹੋ ਰਿਹਾ ਹੈ...",
                "No results found": "ਕੋਈ ਨਤੀਜੇ ਨਹੀਂ ਮਿਲੇ",
                "Community service": "ਭਾਈਚਾਰੇ ਦੀ ਸੇਵਾ",
                "Serve.": "ਸੇਵਾ ਕਰੋ।",
                "Track.": "ਰਿਕਾਰਡ ਰੱਖੋ।",
                "Achieve.": "ਟੀਚੇ ਹਾਸਲ ਕਰੋ।",
                "Create Account →": "ਖਾਤਾ ਬਣਾਓ →",
                "QR Code": "QR ਕੋਡ",
                "A+ Text": "A+ ਵੱਡਾ ਅੱਖਰ",
                "English": "ਅੰਗਰੇਜ਼ੀ",
                "Scan to Open Smart Seva": "Smart Seva ਖੋਲ੍ਹਣ ਲਈ ਸਕੈਨ ਕਰੋ",
                "Your Smart Seva helper": "ਤੁਹਾਡਾ Smart Seva ਸਹਾਇਕ",
                "How to sign up": "ਸਾਈਨ ਅੱਪ ਕਿਵੇਂ ਕਰੀਏ",
                "Hours approval": "ਘੰਟਿਆਂ ਦੀ ਮਨਜ਼ੂਰੀ",
                "Send": "ਭੇਜੋ",
                "Seva Opportunities": "ਸੇਵਾ ਦੇ ਮੌਕੇ",
                "Find Seva Opportunities": "ਸੇਵਾ ਦੇ ਮੌਕੇ ਲੱਭੋ",
                "Create a new account": "ਨਵਾਂ ਖਾਤਾ ਬਣਾਓ",
                "Already have an account?": "ਕੀ ਤੁਹਾਡੇ ਕੋਲ ਪਹਿਲਾਂ ਹੀ ਖਾਤਾ ਹੈ?",
                "Don't have an account?": "ਕੀ ਤੁਹਾਡੇ ਕੋਲ ਖਾਤਾ ਨਹੀਂ ਹੈ?",
                "Forgot password?": "ਪਾਸਵਰਡ ਭੁੱਲ ਗਏ?",
                "Reset Password": "ਪਾਸਵਰਡ ਰੀਸੈੱਟ ਕਰੋ",
                "Confirm Password": "ਪਾਸਵਰਡ ਦੀ ਪੁਸ਼ਟੀ ਕਰੋ",
                "Current Password": "ਮੌਜੂਦਾ ਪਾਸਵਰਡ",
                "New Password": "ਨਵਾਂ ਪਾਸਵਰਡ",
                "Update Profile": "ਪ੍ਰੋਫ਼ਾਈਲ ਅੱਪਡੇਟ ਕਰੋ",
                "Save Changes": "ਤਬਦੀਲੀਆਂ ਸੇਵ ਕਰੋ",
                "Personal Information": "ਨਿੱਜੀ ਜਾਣਕਾਰੀ",
                "Account Settings": "ਖਾਤਾ ਸੈਟਿੰਗਾਂ",
                "My Profile": "ਮੇਰੀ ਪ੍ਰੋਫ਼ਾਈਲ",
                "My Notifications": "ਮੇਰੀਆਂ ਸੂਚਨਾਵਾਂ",
                "No notifications": "ਕੋਈ ਸੂਚਨਾਵਾਂ ਨਹੀਂ",
                "Mark all as read": "ਸਭ ਨੂੰ ਪੜ੍ਹਿਆ ਹੋਇਆ ਮਾਰਕ ਕਰੋ",
                "View All": "ਸਭ ਵੇਖੋ",
                "View Details": "ਵੇਰਵੇ ਵੇਖੋ",
                "Learn More": "ਹੋਰ ਜਾਣੋ",
                "Get Started": "ਸ਼ੁਰੂ ਕਰੋ",
                "Welcome back": "ਵਾਪਸ ਜੀ ਆਇਆਂ ਨੂੰ",
                "Welcome to Smart Seva": "Smart Seva ਵਿੱਚ ਜੀ ਆਇਆਂ ਨੂੰ",
                "Serve. Track. Achieve.": "ਸੇਵਾ ਕਰੋ। ਰਿਕਾਰਡ ਰੱਖੋ। ਟੀਚੇ ਹਾਸਲ ਕਰੋ।",
                "Smart Seva helps students participate in": "Smart Seva ਵਿਦਿਆਰਥੀਆਂ ਨੂੰ ਭਾਗ ਲੈਣ ਵਿੱਚ ਮਦਦ ਕਰਦਾ ਹੈ",
                "community service, track verified hours,": "ਭਾਈਚਾਰੇ ਦੀ ਸੇਵਾ ਵਿੱਚ, ਪ੍ਰਮਾਣਿਤ ਘੰਟਿਆਂ ਦਾ ਰਿਕਾਰਡ ਰੱਖਣ ਵਿੱਚ",
                "and earn certificates.": "ਅਤੇ ਸਰਟੀਫਿਕੇਟ ਹਾਸਲ ਕਰਨ ਵਿੱਚ।",
                "Available Seva": "ਉਪਲਬਧ ਸੇਵਾ",
                "Upcoming Events": "ਆਉਣ ਵਾਲੇ ਸਮਾਗਮ",
                "Past Events": "ਪਿਛਲੇ ਸਮਾਗਮ",
                "Event Details": "ਸਮਾਗਮ ਦੇ ਵੇਰਵੇ",
                "Event Name": "ਸਮਾਗਮ ਦਾ ਨਾਮ",
                "Seva Details": "ਸੇਵਾ ਦੇ ਵੇਰਵੇ",
                "Seva Name": "ਸੇਵਾ ਦਾ ਨਾਮ",
                "Paath Slots": "ਪਾਠ ਦੇ ਸਮੇਂ",
                "Pantry Needs": "ਪੈਂਟਰੀ ਦੀਆਂ ਲੋੜਾਂ",
                "Food Donations": "ਭੋਜਨ ਦਾਨ",
                "Donate Items": "ਸਮਾਨ ਦਾਨ ਕਰੋ",
                "Donation History": "ਦਾਨ ਦਾ ਇਤਿਹਾਸ",
                "Volunteer Hours": "ਵਲੰਟੀਅਰ ਘੰਟੇ",
                "Total Hours": "ਕੁੱਲ ਘੰਟੇ",
                "Goal Hours": "ਟੀਚੇ ਦੇ ਘੰਟੇ",
                "Hours Completed": "ਪੂਰੇ ਕੀਤੇ ਘੰਟੇ",
                "Hours Pending Approval": "ਮਨਜ਼ੂਰੀ ਲਈ ਬਾਕੀ ਘੰਟੇ",
                "Pending Approval": "ਮਨਜ਼ੂਰੀ ਬਾਕੀ",
                "Awaiting Approval": "ਮਨਜ਼ੂਰੀ ਦੀ ਉਡੀਕ",
                "Approved": "ਮਨਜ਼ੂਰ",
                "Rejected": "ਰੱਦ ਕੀਤਾ",
                "Pending": "ਬਾਕੀ",
                "Completed": "ਪੂਰਾ ਹੋਇਆ",
                "Upcoming": "ਆਉਣ ਵਾਲਾ",
                "Past": "ਪਿਛਲਾ",
                "Available": "ਉਪਲਬਧ",
                "Unavailable": "ਉਪਲਬਧ ਨਹੀਂ",
                "Full": "ਭਰ ਗਿਆ",
                "Capacity": "ਸਮਰੱਥਾ",
                "Spots Available": "ਥਾਵਾਂ ਉਪਲਬਧ",
                "People Signed Up": "ਸਾਈਨ ਅੱਪ ਕੀਤੇ ਲੋਕ",
                "Signed Up": "ਸਾਈਨ ਅੱਪ ਕੀਤਾ",
                "Sign Up Now": "ਹੁਣੇ ਸਾਈਨ ਅੱਪ ਕਰੋ",
                "Withdraw Sign-up": "ਸਾਈਨ-ਅੱਪ ਵਾਪਸ ਲਓ",
                "Are you sure?": "ਕੀ ਤੁਸੀਂ ਯਕੀਨੀ ਹੋ?",
                "Please try again.": "ਕਿਰਪਾ ਕਰਕੇ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।",
                "Something went wrong.": "ਕੁਝ ਗਲਤ ਹੋ ਗਿਆ।",
                "No data available": "ਕੋਈ ਡਾਟਾ ਉਪਲਬਧ ਨਹੀਂ",
                "No Seva opportunities found": "ਸੇਵਾ ਦੇ ਕੋਈ ਮੌਕੇ ਨਹੀਂ ਮਿਲੇ",
                "No events found": "ਕੋਈ ਸਮਾਗਮ ਨਹੀਂ ਮਿਲਿਆ",
                "Start Date": "ਸ਼ੁਰੂਆਤੀ ਤਾਰੀਖ",
                "End Date": "ਅੰਤਿਮ ਤਾਰੀਖ",
                "Start Time": "ਸ਼ੁਰੂਆਤੀ ਸਮਾਂ",
                "End Time": "ਅੰਤਿਮ ਸਮਾਂ",
                "Date Created": "ਬਣਾਉਣ ਦੀ ਤਾਰੀਖ",
                "Last Updated": "ਆਖਰੀ ਅੱਪਡੇਟ",
                "Created By": "ਵੱਲੋਂ ਬਣਾਇਆ",
                "Required": "ਲਾਜ਼ਮੀ",
                "Optional": "ਵਿਕਲਪਿਕ",
                "Yes": "ਹਾਂ",
                "No": "ਨਹੀਂ",
                "None": "ਕੋਈ ਨਹੀਂ",
                "All": "ਸਾਰੇ",
                "Today": "ਅੱਜ",
                "Yesterday": "ਕੱਲ੍ਹ",
                "This Week": "ਇਸ ਹਫ਼ਤੇ",
                "This Month": "ਇਸ ਮਹੀਨੇ",
                "Apply": "ਲਾਗੂ ਕਰੋ",
                "Clear": "ਸਾਫ਼ ਕਰੋ",
                "Reset": "ਰੀਸੈੱਟ ਕਰੋ",
                "Refresh": "ਤਾਜ਼ਾ ਕਰੋ",
                "Download": "ਡਾਊਨਲੋਡ ਕਰੋ",
                "Upload": "ਅੱਪਲੋਡ ਕਰੋ",
                "Print": "ਪ੍ਰਿੰਟ ਕਰੋ",
                "Copy": "ਕਾਪੀ ਕਰੋ",
                "Continue": "ਜਾਰੀ ਰੱਖੋ",
                "Continue →": "ਜਾਰੀ ਰੱਖੋ →",
                "Get Help": "ਮਦਦ ਲਵੋ",
                "Help": "ਮਦਦ",
                "Instructions": "ਹਦਾਇਤਾਂ",
                "How it works": "ਇਹ ਕਿਵੇਂ ਕੰਮ ਕਰਦਾ ਹੈ",
                "Frequently Asked Questions": "ਅਕਸਰ ਪੁੱਛੇ ਜਾਂਦੇ ਸਵਾਲ",
                "Contact Us": "ਸਾਡੇ ਨਾਲ ਸੰਪਰਕ ਕਰੋ",
                "Privacy Policy": "ਪਰਦੇਦਾਰੀ ਨੀਤੀ",
                "Terms of Service": "ਸੇਵਾ ਦੀਆਂ ਸ਼ਰਤਾਂ",
                "Thank you!": "ਧੰਨਵਾਦ!",
                "Thank you": "ਧੰਨਵਾਦ",
                "Please wait…": "ਕਿਰਪਾ ਕਰਕੇ ਉਡੀਕ ਕਰੋ…",
                "Please wait...": "ਕਿਰਪਾ ਕਰਕੇ ਉਡੀਕ ਕਰੋ...",
                "You are not authorized to view this page.": "ਤੁਹਾਨੂੰ ਇਹ ਪੰਨਾ ਵੇਖਣ ਦੀ ਇਜਾਜ਼ਤ ਨਹੀਂ ਹੈ।",
                "An error occurred.": "ਇੱਕ ਗਲਤੀ ਹੋਈ।",
                "Login to your account": "ਆਪਣੇ ਖਾਤੇ ਵਿੱਚ ਲਾਗ ਇਨ ਕਰੋ",
                "Create your account": "ਆਪਣਾ ਖਾਤਾ ਬਣਾਓ",
                "Your name": "ਤੁਹਾਡਾ ਨਾਮ",
                "Full Name": "ਪੂਰਾ ਨਾਮ",
                "Email Address": "ਈਮੇਲ ਪਤਾ",
                "Enter your email": "ਆਪਣਾ ਈਮੇਲ ਦਰਜ ਕਰੋ",
                "Enter your password": "ਆਪਣਾ ਪਾਸਵਰਡ ਦਰਜ ਕਰੋ",
                "Remember me": "ਮੈਨੂੰ ਯਾਦ ਰੱਖੋ",
                "Show password": "ਪਾਸਵਰਡ ਦਿਖਾਓ",
                "Hide password": "ਪਾਸਵਰਡ ਲੁਕਾਓ",
                "Dashboard Overview": "ਡੈਸ਼ਬੋਰਡ ਦੀ ਝਲਕ",
                "Recent Activity": "ਹਾਲੀਆ ਗਤੀਵਿਧੀ",
                "Quick Actions": "ਤੁਰੰਤ ਕਾਰਵਾਈਆਂ",
                "Your Progress": "ਤੁਹਾਡੀ ਤਰੱਕੀ",
                "Community Impact": "ਭਾਈਚਾਰੇ 'ਤੇ ਪ੍ਰਭਾਵ",
                "Total Volunteers": "ਕੁੱਲ ਵਲੰਟੀਅਰ",
                "Total Seva Hours": "ਸੇਵਾ ਦੇ ਕੁੱਲ ਘੰਟੇ",
                "Students": "ਵਿਦਿਆਰਥੀ",
                "Volunteers": "ਵਲੰਟੀਅਰ",
                "Opportunity": "ਮੌਕਾ",
                "Opportunities": "ਮੌਕੇ",
                "Title": "ਸਿਰਲੇਖ",
                "Message": "ਸੁਨੇਹਾ",
                "Notes": "ਨੋਟਸ",
                "Reason": "ਕਾਰਨ",
                "Category": "ਸ਼੍ਰੇਣੀ",
                "Type": "ਕਿਸਮ",
                "Quantity": "ਮਾਤਰਾ",
                "Item": "ਚੀਜ਼",
                "Items": "ਚੀਜ਼ਾਂ",
                "Address": "ਪਤਾ",
                "City": "ਸ਼ਹਿਰ",
                "State": "ਰਾਜ",
                "Zip Code": "ਜ਼ਿਪ ਕੋਡ",
                "Organization": "ਸੰਸਥਾ",
                "Website": "ਵੈੱਬਸਾਈਟ",
                "Start": "ਸ਼ੁਰੂ ਕਰੋ",
                "Finish": "ਮੁਕੰਮਲ ਕਰੋ",
                "Complete": "ਪੂਰਾ ਕਰੋ",
                "Approve": "ਮਨਜ਼ੂਰ ਕਰੋ",
                "Reject": "ਰੱਦ ਕਰੋ",
                "Manage Users": "ਵਰਤੋਂਕਾਰ ਪ੍ਰਬੰਧਨ",
                "Manage Sign-ups": "ਸਾਈਨ-ਅੱਪ ਪ੍ਰਬੰਧਨ",
                "Review": "ਸਮੀਖਿਆ ਕਰੋ",
                "Reports": "ਰਿਪੋਰਟਾਂ",
                "Analytics": "ਵਿਸ਼ਲੇਸ਼ਣ",
                "Export": "ਐਕਸਪੋਰਟ ਕਰੋ",
                "Import": "ਇੰਪੋਰਟ ਕਰੋ",
                "English Version": "ਅੰਗਰੇਜ਼ੀ ਵਰਜਨ",
                "Punjabi": "ਪੰਜਾਬੀ",
                "Return to English": "ਅੰਗਰੇਜ਼ੀ ਵਿੱਚ ਵਾਪਸ ਜਾਓ",
                "Hi! I can help you understand sign-ups, check-in/out, approved hours, and finding Seva opportunities. What would you like to know?": "ਸਤ ਸ੍ਰੀ ਅਕਾਲ! ਮੈਂ ਤੁਹਾਨੂੰ ਸਾਈਨ-ਅੱਪ, ਚੈੱਕ-ਇਨ/ਚੈੱਕ-ਆਉਟ, ਮਨਜ਼ੂਰਸ਼ੁਦਾ ਘੰਟਿਆਂ ਅਤੇ ਸੇਵਾ ਦੇ ਮੌਕੇ ਲੱਭਣ ਵਿੱਚ ਮਦਦ ਕਰ ਸਕਦਾ ਹਾਂ। ਤੁਸੀਂ ਕੀ ਜਾਣਨਾ ਚਾਹੁੰਦੇ ਹੋ?",
                "Seva Bot can make mistakes. Only admins can approve or change service hours.": "ਸੇਵਾ ਬੋਟ ਤੋਂ ਗਲਤੀਆਂ ਹੋ ਸਕਦੀਆਂ ਹਨ। ਸਿਰਫ਼ ਐਡਮਿਨ ਹੀ ਸੇਵਾ ਦੇ ਘੰਟਿਆਂ ਨੂੰ ਮਨਜ਼ੂਰ ਜਾਂ ਬਦਲ ਸਕਦੇ ਹਨ।",
                "I couldn't connect just now. Please try again.": "ਮੈਂ ਹੁਣੇ ਜੁੜ ਨਹੀਂ ਸਕਿਆ। ਕਿਰਪਾ ਕਰਕੇ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।",
                "Try changing your filters or check back soon.": "ਆਪਣੇ ਫਿਲਟਰ ਬਦਲ ਕੇ ਵੇਖੋ ਜਾਂ ਕੁਝ ਸਮੇਂ ਬਾਅਦ ਮੁੜ ਜਾਂਚ ਕਰੋ।",
                "Showing all Seva opportunities.": "ਸੇਵਾ ਦੇ ਸਾਰੇ ਮੌਕੇ ਦਿਖਾਏ ਜਾ ਰਹੇ ਹਨ।",
                "Find the right opportunity, check availability, and plan your service.": "ਆਪਣੇ ਲਈ ਢੁੱਕਵਾਂ ਮੌਕਾ ਲੱਭੋ, ਉਪਲਬਧਤਾ ਵੇਖੋ ਅਤੇ ਆਪਣੀ ਸੇਵਾ ਦੀ ਯੋਜਨਾ ਬਣਾਓ।",
                "Click a Seva on the calendar to filter the list by that date.": "ਉਸ ਤਾਰੀਖ਼ ਦੀ ਸੂਚੀ ਵੇਖਣ ਲਈ ਕੈਲੰਡਰ ਵਿੱਚ ਕਿਸੇ ਸੇਵਾ 'ਤੇ ਕਲਿੱਕ ਕਰੋ।",
                "The administrator has not published any paath slots.": "ਐਡਮਿਨ ਨੇ ਹਾਲੇ ਪਾਠ ਲਈ ਕੋਈ ਸਮਾਂ-ਸਲਾਟ ਪ੍ਰਕਾਸ਼ਿਤ ਨਹੀਂ ਕੀਤਾ।",
                "Choose a date and time to sponsor a paath. Your request will be reviewed by an administrator.": "ਪਾਠ ਦੀ ਸੇਵਾ ਲਈ ਤਾਰੀਖ਼ ਅਤੇ ਸਮਾਂ ਚੁਣੋ। ਤੁਹਾਡੀ ਬੇਨਤੀ ਦੀ ਸਮੀਖਿਆ ਐਡਮਿਨ ਵੱਲੋਂ ਕੀਤੀ ਜਾਵੇਗੀ।",
                "Create time-based sponsorship slots and review requests.": "ਸਮੇਂ ਅਨੁਸਾਰ ਸਹਿਯੋਗ ਦੇ ਸਲਾਟ ਬਣਾਓ ਅਤੇ ਬੇਨਤੀਆਂ ਦੀ ਸਮੀਖਿਆ ਕਰੋ।",
                "No paath slots published yet.": "ਹਾਲੇ ਪਾਠ ਲਈ ਕੋਈ ਸਲਾਟ ਪ੍ਰਕਾਸ਼ਿਤ ਨਹੀਂ ਕੀਤਾ ਗਿਆ।",
                "No sponsorship requests yet.": "ਹਾਲੇ ਸਹਿਯੋਗ ਲਈ ਕੋਈ ਬੇਨਤੀਆਂ ਨਹੀਂ ਹਨ।",
                "This Seva is closed because its end time has passed.": "ਇਸ ਸੇਵਾ ਦਾ ਸਮਾਂ ਸਮਾਪਤ ਹੋਣ ਕਰਕੇ ਇਹ ਬੰਦ ਹੈ।",
                "Only future signups that have not been checked in can be cancelled.": "ਸਿਰਫ਼ ਭਵਿੱਖ ਦੀਆਂ ਉਹ ਬੁਕਿੰਗਾਂ ਰੱਦ ਕੀਤੀਆਂ ਜਾ ਸਕਦੀਆਂ ਹਨ ਜਿਨ੍ਹਾਂ ਲਈ ਚੈੱਕ-ਇਨ ਨਹੀਂ ਹੋਇਆ।",
                "Keep a live list of ingredients and offer unused surplus to another gurdwara.": "ਸਮੱਗਰੀ ਦੀ ਅੱਪਡੇਟ ਸੂਚੀ ਰੱਖੋ ਅਤੇ ਬਚੀ ਹੋਈ ਵਾਧੂ ਸਮੱਗਰੀ ਕਿਸੇ ਹੋਰ ਗੁਰਦੁਆਰੇ ਨੂੰ ਦਿਓ।",
                "This need is fully covered": "ਇਸ ਲੋੜ ਲਈ ਸਾਰਾ ਸਮਾਨ ਮਿਲ ਗਿਆ ਹੈ",
                "kg and lb are converted automatically.": "ਕਿਲੋਗ੍ਰਾਮ ਅਤੇ ਪੌਂਡ ਦੀ ਇਕਾਈ ਆਪਣੇ ਆਪ ਬਦਲੀ ਜਾਂਦੀ ਹੈ।",
                "Choose an ingredient published by the administrator and sign up to bring it.": "ਐਡਮਿਨ ਵੱਲੋਂ ਦਰਜ ਕੀਤੀ ਸਮੱਗਰੀ ਚੁਣੋ ਅਤੇ ਇਸ ਨੂੰ ਲਿਆਉਣ ਲਈ ਸਾਈਨ ਅੱਪ ਕਰੋ।",
                "No ingredient requests yet.": "ਹਾਲੇ ਸਮੱਗਰੀ ਲਈ ਕੋਈ ਬੇਨਤੀਆਂ ਨਹੀਂ ਹਨ।",
                "The administrator has not published any food ingredient needs.": "ਐਡਮਿਨ ਨੇ ਹਾਲੇ ਭੋਜਨ ਸਮੱਗਰੀ ਦੀਆਂ ਲੋੜਾਂ ਪ੍ਰਕਾਸ਼ਿਤ ਨਹੀਂ ਕੀਤੀਆਂ।",
                "Publish the ingredients students should bring and review their commitments.": "ਉਹ ਸਮੱਗਰੀ ਦਰਜ ਕਰੋ ਜੋ ਵਿਦਿਆਰਥੀਆਂ ਨੇ ਲਿਆਉਣੀ ਹੈ ਅਤੇ ਉਨ੍ਹਾਂ ਦੀਆਂ ਵਚਨਬੱਧਤਾਵਾਂ ਦੀ ਸਮੀਖਿਆ ਕਰੋ।",
                "For weight-based ingredients, choose kg or lb. Smart Seva converts kg and lb automatically.": "ਭਾਰ ਅਨੁਸਾਰ ਸਮੱਗਰੀ ਲਈ ਕਿਲੋਗ੍ਰਾਮ ਜਾਂ ਪੌਂਡ ਚੁਣੋ। Smart Seva ਇਹ ਇਕਾਈਆਂ ਆਪਣੇ ਆਪ ਬਦਲਦਾ ਹੈ।",
                "Optional notes for students": "ਵਿਦਿਆਰਥੀਆਂ ਲਈ ਵਿਕਲਪਿਕ ਨੋਟਸ",
                "You have not signed up for any Sevas yet. Browse Seva opportunities to get started.": "ਤੁਸੀਂ ਹਾਲੇ ਕਿਸੇ ਸੇਵਾ ਲਈ ਸਾਈਨ ਅੱਪ ਨਹੀਂ ਕੀਤਾ। ਸ਼ੁਰੂ ਕਰਨ ਲਈ ਸੇਵਾ ਦੇ ਮੌਕੇ ਵੇਖੋ।",
                "A personal schedule of Seva opportunities you have signed up for. Rejected signups are not shown.": "ਤੁਹਾਡੇ ਵੱਲੋਂ ਚੁਣੀਆਂ ਸੇਵਾਵਾਂ ਦਾ ਨਿੱਜੀ ਸਮਾਂ-ਸਾਰਣੀ। ਰੱਦ ਕੀਤੀਆਂ ਬੁਕਿੰਗਾਂ ਇੱਥੇ ਨਹੀਂ ਦਿਖਾਈਆਂ ਜਾਂਦੀਆਂ।",
                "Pending signups are awaiting approval. Approved signups are confirmed.": "ਬਾਕੀ ਬੁਕਿੰਗਾਂ ਮਨਜ਼ੂਰੀ ਦੀ ਉਡੀਕ ਕਰ ਰਹੀਆਂ ਹਨ। ਮਨਜ਼ੂਰ ਬੁਕਿੰਗਾਂ ਦੀ ਪੁਸ਼ਟੀ ਹੋ ਚੁੱਕੀ ਹੈ।",
                "Monthly participation will appear here after the first Seva hours are approved.": "ਪਹਿਲੇ ਸੇਵਾ ਘੰਟੇ ਮਨਜ਼ੂਰ ਹੋਣ ਤੋਂ ਬਾਅਦ ਮਹੀਨਾਵਾਰ ਭਾਗੀਦਾਰੀ ਇੱਥੇ ਦਿਖਾਈ ਦੇਵੇਗੀ।",
                "A privacy-friendly snapshot of what our community has accomplished together. Only aggregate totals are shown.": "ਇਹ ਸਾਡੇ ਭਾਈਚਾਰੇ ਦੀਆਂ ਸਾਂਝੀਆਂ ਪ੍ਰਾਪਤੀਆਂ ਦਾ ਨਿੱਜਤਾ-ਸੁਰੱਖਿਅਤ ਸਾਰ ਹੈ। ਸਿਰਫ਼ ਕੁੱਲ ਅੰਕੜੇ ਦਿਖਾਏ ਜਾਂਦੇ ਹਨ।",
                "Bars compare approved hours month by month. Only verified hours are counted.": "ਇਹ ਬਾਰ ਹਰ ਮਹੀਨੇ ਦੇ ਮਨਜ਼ੂਰ ਘੰਟਿਆਂ ਦੀ ਤੁਲਨਾ ਕਰਦੇ ਹਨ। ਸਿਰਫ਼ ਤਸਦੀਕ ਕੀਤੇ ਘੰਟੇ ਗਿਣੇ ਜਾਂਦੇ ਹਨ।",
                "Every hour of service and every pantry contribution helps strengthen the community.": "ਸੇਵਾ ਦਾ ਹਰ ਘੰਟਾ ਅਤੇ ਪੈਂਟਰੀ ਲਈ ਹਰ ਯੋਗਦਾਨ ਭਾਈਚਾਰੇ ਨੂੰ ਮਜ਼ਬੂਤ ਬਣਾਉਂਦਾ ਹੈ।",
                "See only the Sevas you have signed up for in a personal calendar.": "ਆਪਣੇ ਨਿੱਜੀ ਕੈਲੰਡਰ ਵਿੱਚ ਸਿਰਫ਼ ਉਹ ਸੇਵਾਵਾਂ ਵੇਖੋ ਜਿਨ੍ਹਾਂ ਲਈ ਤੁਸੀਂ ਸਾਈਨ ਅੱਪ ਕੀਤਾ ਹੈ।",
                "See the community's verified service hours, volunteer participation, and pantry donation activity.": "ਭਾਈਚਾਰੇ ਦੇ ਤਸਦੀਕ ਕੀਤੇ ਸੇਵਾ ਘੰਟੇ, ਵਲੰਟੀਅਰਾਂ ਦੀ ਭਾਗੀਦਾਰੀ ਅਤੇ ਪੈਂਟਰੀ ਦਾਨ ਦੀ ਗਤੀਵਿਧੀ ਵੇਖੋ।",
                "Stay updated on Hola Mahalla, Vaisakhi, and other special community gatherings.": "ਹੋਲਾ ਮਹੱਲਾ, ਵਿਸਾਖੀ ਅਤੇ ਹੋਰ ਖ਼ਾਸ ਭਾਈਚਾਰਕ ਸਮਾਗਮਾਂ ਬਾਰੇ ਜਾਣਕਾਰੀ ਲੈਂਦੇ ਰਹੋ।",
                "Add and maintain upcoming community events.": "ਆਉਣ ਵਾਲੇ ਭਾਈਚਾਰਕ ਸਮਾਗਮ ਸ਼ਾਮਲ ਕਰੋ ਅਤੇ ਉਨ੍ਹਾਂ ਦੀ ਜਾਣਕਾਰੀ ਅੱਪਡੇਟ ਰੱਖੋ।",
                "Describe the event...": "ਸਮਾਗਮ ਦਾ ਵੇਰਵਾ ਦਿਓ...",
                "Describe the seva opportunity...": "ਸੇਵਾ ਦੇ ਮੌਕੇ ਦਾ ਵੇਰਵਾ ਦਿਓ...",
                "Create seva opportunities and review completed service hours.": "ਸੇਵਾ ਦੇ ਮੌਕੇ ਬਣਾਓ ਅਤੇ ਪੂਰੇ ਕੀਤੇ ਸੇਵਾ ਘੰਟਿਆਂ ਦੀ ਸਮੀਖਿਆ ਕਰੋ।",
                "No events created yet.": "ਹਾਲੇ ਕੋਈ ਸਮਾਗਮ ਨਹੀਂ ਬਣਾਇਆ ਗਿਆ।",
                "No events found": "ਕੋਈ ਸਮਾਗਮ ਨਹੀਂ ਮਿਲਿਆ",
                "No activity has been recorded yet. New actions will appear here.": "ਹਾਲੇ ਕੋਈ ਗਤੀਵਿਧੀ ਦਰਜ ਨਹੀਂ ਹੋਈ। ਨਵੀਆਂ ਕਾਰਵਾਈਆਂ ਇੱਥੇ ਦਿਖਾਈ ਦੇਣਗੀਆਂ।",
                "Choose a limit such as 10 or 15. Enter 0 for unlimited signups.": "10 ਜਾਂ 15 ਵਰਗੀ ਹੱਦ ਚੁਣੋ। ਬੇਹੱਦ ਸਾਈਨ-ਅੱਪ ਲਈ 0 ਦਰਜ ਕਰੋ।",
                "Your first milestone will appear after your first approved Seva.": "ਤੁਹਾਡਾ ਪਹਿਲਾ ਮੀਲ ਪੱਥਰ ਪਹਿਲੀ ਸੇਵਾ ਮਨਜ਼ੂਰ ਹੋਣ ਤੋਂ ਬਾਅਦ ਦਿਖਾਈ ਦੇਵੇਗਾ।",
                "Ask about Smart Seva…": "Smart Seva ਬਾਰੇ ਪੁੱਛੋ…",
                "Food, cleanup, community...": "ਭੋਜਨ, ਸਫ਼ਾਈ, ਭਾਈਚਾਰਾ...",
                "Gurdwara, Fremont...": "ਗੁਰਦੁਆਰਾ, ਫ੍ਰੀਮਾਂਟ...",
                "Rice, lentils, flour...": "ਚੌਲ, ਦਾਲਾਂ, ਆਟਾ...",
                "Gurdwara name and city": "ਗੁਰਦੁਆਰੇ ਦਾ ਨਾਮ ਅਤੇ ਸ਼ਹਿਰ",
                "Details about this paath": "ਇਸ ਪਾਠ ਬਾਰੇ ਵੇਰਵੇ"
            };

const translationAttributes = ['placeholder', 'title', 'aria-label', 'alt'] as const;

// Cache successful translations across page navigation. This avoids repeatedly
// requesting the same labels when users move between app sections.
const pageTranslationCache = new Map<string, string>();

async function translateMarkup(nodes: MobileMarkupNode[]): Promise<MobileMarkupNode[]> {
  const phrases = new Set<string>();
  const collect = (node: MobileMarkupNode) => {
    if (typeof node === 'string') {
      const value = node.trim().replace(/\s+/g, ' ');
      if (value && !/[\u0A00-\u0A7F]/.test(value)) phrases.add(value);
      return;
    }
    for (const key of translationAttributes) {
      const value = node.attrs[key]?.trim();
      if (value && !/[\u0A00-\u0A7F]/.test(value)) phrases.add(value);
    }
    node.children.forEach(collect);
  };
  nodes.forEach(collect);

  const translations = new Map<string, string>();
  const pending = [...phrases].filter((phrase) =>
    !legacyPunjabiDictionary[phrase] && !pageTranslationCache.has(phrase)
  );

  // Larger management pages have many labels, so retry temporary throttling
  // or network failures rather than silently abandoning translation.
  for (let i = 0; i < pending.length; i += 4) {
    await Promise.all(pending.slice(i, i + 4).map(async (phrase) => {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          const url = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=pa&dt=t&q=' + encodeURIComponent(phrase);
          const response = await fetch(url);
          if (!response.ok) throw new Error('Translation service temporarily unavailable');
          const data: unknown = await response.json();
          if (Array.isArray(data) && Array.isArray(data[0])) {
            const result = data[0].map((part: unknown) =>
              Array.isArray(part) && typeof part[0] === 'string' ? part[0] : ''
            ).join('');
            if (result) {
              translations.set(phrase, result);
              pageTranslationCache.set(phrase, result);
              break;
            }
          }
        } catch {
          // If all retries fail, keep the original text for this phrase.
        }
        if (attempt < 2) {
          await new Promise((resolve) => setTimeout(resolve, 350 * (attempt + 1)));
        }
      }
    }));
    if (i + 4 < pending.length) await new Promise((resolve) => setTimeout(resolve, 250));
  }

  const translate = (value: string) => {
    const normalized = value.trim().replace(/\s+/g, ' ');
    const result = legacyPunjabiDictionary[normalized] ||
      pageTranslationCache.get(normalized) || translations.get(normalized);
    if (!result) return value;
    const leading = (value.match(/^\s*/) || [''])[0];
    const trailing = (value.match(/\s*$/) || [''])[0];
    return leading + result + trailing;
  };

  const visit = (node: MobileMarkupNode): MobileMarkupNode => {
    if (typeof node === 'string') return translate(node);
    const attrs = { ...node.attrs };
    for (const key of translationAttributes) {
      if (attrs[key]) attrs[key] = translate(attrs[key]);
    }
    return { ...node, attrs, children: node.children.map(visit) };
  };
  return nodes.map(visit);
}

function removeDuplicateDashboardBrand(node: MobileMarkupNode): MobileMarkupNode | null {
  if (typeof node === 'string') return node;
  const classes = new Set((node.attrs.class || '').split(/\\s+/).filter(Boolean));
  if (classes.has('dashboard-brand')) return null;
  return { ...node, children: node.children.map(removeDuplicateDashboardBrand).filter((child): child is MobileMarkupNode => child !== null) };
}

function PageNode({
  node,
  fontScale,
  onNavigate,
  onOpenExternal,
  onSubmit,
  translated,
  compact,
}: {
  node: MobileMarkupNode;
  fontScale: number;
  onNavigate: Props['onNavigate'];
  onOpenExternal: Props['onOpenExternal'];
  onSubmit: Props['onSubmit'];
  translated: boolean;
  compact: boolean;
}) {
  return (
    <RenderNode
      context={{
        fields: {},
        setField: () => undefined,
        submit: () => undefined,
        onNavigate,
        onOpenExternal,
        fontScale,
        translated,
        compact,
      }}
      node={node}
      onSubmit={onSubmit}
    />
  );
}

function RenderNode({
  node,
  context,
  onSubmit,
}: {
  node: MobileMarkupNode;
  context: RenderContext;
  onSubmit: Props['onSubmit'];
}) {
  if (typeof node === 'string') {
    return (
      <Text style={[styles.body, { fontFamily: 'Manrope_400Regular',
    fontSize: 14 * context.fontScale }]}>
        {removeEmoji(translateText(node, context.translated))}
      </Text>
    );
  }
  const { tag, attrs, children } = node;
  const classes = new Set((attrs.class || '').split(/\s+/).filter(Boolean));
  const childNodes = children.map((child, index) => (
    <RenderNode
      context={context}
      key={`${tag}-${index}`}
      node={child}
      onSubmit={onSubmit}
    />
  ));
  if (tag === 'form') {
    return (
      <MobileForm attrs={attrs} context={context} onSubmit={onSubmit}>
        {children}
      </MobileForm>
    );
  }
  if (tag === 'input' || tag === 'textarea') {
    return <FieldInput attrs={attrs} context={context} multiline={tag === 'textarea'} />;
  }
  if (tag === 'select') {
    return (
      <SelectInput attrs={attrs} context={context}>
        {children}
      </SelectInput>
    );
  }
  if (tag === 'button') {
    if ((attrs.type || 'submit').toLowerCase() === 'button') {
      return (
        <Text style={[styles.muted, { fontFamily: 'Manrope_400Regular',
    fontSize: 13 * context.fontScale }]}>
          {translateText(children.map((child) => flattenText(child)).join(''), context.translated)}
        </Text>
      );
    }
    return (
      <Pressable onPress={context.submit} style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
        <Text style={[styles.buttonText, { fontFamily: 'Manrope_400Regular',
    fontSize: 13 * context.fontScale }]}>
          {translateText(children.map((child) => flattenText(child)).join('').trim() || 'Submit', context.translated)}
        </Text>
      </Pressable>
    );
  }
  if (tag === 'a') {
    const href = attrs.href || '';
    if (href.startsWith('/certificate/') && href.endsWith('/download')) return null;
    const activate = () => {
      if (href.startsWith('/') && !href.startsWith('//')) {
        context.onNavigate(href);
      } else if (href.startsWith('https://')) {
        context.onOpenExternal(href);
      }
    };
    if (classes.has('dashboard-action-card')) {
      const isActionPart = (candidate: MobileMarkupNode, className: string): boolean => {
        if (typeof candidate === 'string') return false;
        if ((candidate.attrs.class || '').split(/\\s+/).includes(className)) return true;
        return candidate.children.some((child) => isActionPart(child, className));
      };
      const iconNodes = children.filter((child) => isActionPart(child, 'dashboard-action-icon'));
      const arrowNodes = children.filter((child) => isActionPart(child, 'dashboard-action-arrow'));
      const textNodes = children.filter((child) =>
        !isActionPart(child, 'dashboard-action-icon') && !isActionPart(child, 'dashboard-action-arrow')
      );
      return (
        <Pressable onPress={activate} style={({ pressed }) => [
          styles.linkCard,
          styles.dashboardActionCard,
          pressed && styles.pressed,
        ]}>
          {iconNodes.map((child, index) => (
            <RenderNode context={context} key={'action-icon-' + index} node={child} onSubmit={onSubmit} />
          ))}
          <View style={styles.dashboardActionText}>
            {textNodes.map((child, index) => (
              <RenderNode context={context} key={'action-text-' + index} node={child} onSubmit={onSubmit} />
            ))}
          </View>
          {arrowNodes.map((child, index) => (
            <RenderNode context={context} key={'action-arrow-' + index} node={child} onSubmit={onSubmit} />
          ))}
        </Pressable>
      );
    }
    if (classes.has('button') || classes.has('recommended-seva-card')) {
      return (
        <Pressable onPress={activate} style={({ pressed }) => [
          styles.linkCard,
          classes.has('button') && styles.actionCard,
          pressed && styles.pressed,
        ]}>
          {childNodes}
        </Pressable>
      );
    }
    return (
      <Text onPress={activate} style={[styles.link, { fontFamily: 'Manrope_400Regular',
    fontSize: 14 * context.fontScale }]}>
        {translateText(children.map((child) => flattenText(child)).join(''), context.translated)}
      </Text>
    );
  }
  if (['h1', 'h2', 'h3', 'h4'].includes(tag)) {
    return (
      <Text style={[
        tag === 'h1' ? styles.heading : styles.subheading,
        tag === 'h2' && styles.sectionHeading,
        context.compact && tag === 'h1' && styles.headingCompact,
        context.compact && tag === 'h2' && styles.subheadingCompact,
        { fontFamily: 'Manrope_700Bold',
    fontSize: (tag === 'h1' ? (context.compact ? 24 : 30) : tag === 'h2' ? (context.compact ? 19 : 21) : 16) * context.fontScale },
      ]}>
        {childNodes}
      </Text>
    );
  }
  if (tag === 'li') {
    return <View style={styles.listItemText}><Text style={[styles.body, { fontFamily: 'Manrope_400Regular',
    fontSize: 14 * context.fontScale }]}>•  {childNodes}</Text></View>;
  }
  if (['p', 'span', 'strong', 'em', 'small', 'code'].includes(tag)) {
    return (
      <Text style={[
        tag === 'small' || classes.has('muted') ? styles.muted : styles.body,
        tag === 'strong' && styles.strong,
        tag === 'em' && styles.emphasis,
        classes.has('eyebrow') && styles.eyebrow,
        classes.has('dashboard-brand-mark') && styles.dashboardBrandMark,
        classes.has('dashboard-brand-title') && styles.dashboardBrandTitle,
        classes.has('dashboard-action-icon') && styles.dashboardActionIcon,
        classes.has('dashboard-action-label') && styles.dashboardActionLabel,
        classes.has('dashboard-action-arrow') && styles.dashboardActionArrow,
        classes.has('dashboard-greeting-kicker') && styles.dashboardGreetingKicker,
        classes.has('dashboard-blessing') && styles.dashboardBlessing,
        classes.has('stat') && styles.stat,
        classes.has('small') && styles.smallText,
        { fontFamily: classes.has('dashboard-action-label') || classes.has('stat') || classes.has('dashboard-brand-title') || classes.has('dashboard-greeting-kicker') ? 'Manrope_700Bold' : 'Manrope_400Regular',
    fontSize: (tag === 'small' ? 12 : classes.has('stat') ? (context.compact ? 26 : 32) : 14) * context.fontScale },
      ]}>
        {childNodes}
      </Text>
    );
  }
  if (classes.has('stat') || classes.has('eyebrow') || classes.has('small')) {
    return <Text style={[
      classes.has('stat') ? styles.stat : classes.has('eyebrow') ? styles.eyebrow : styles.smallText,
      { fontFamily: 'Manrope_400Regular',
    fontSize: (classes.has('stat') ? (context.compact ? 26 : 32) : 11) * context.fontScale },
    ]}>{childNodes}</Text>;
  }
  if (tag === 'label') {
    return <View style={styles.label}>{childNodes}</View>;
  }
  if (tag === 'br' || tag === 'hr') return <View style={styles.divider} />;
  if (tag === 'table') {
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator style={styles.tableScroll}>
        <View style={styles.dataTable}>{childNodes}</View>
      </ScrollView>
    );
  }
  if (tag === 'thead' || tag === 'tbody' || tag === 'tfoot') {
    return <View>{childNodes}</View>;
  }
  if (tag === 'tr') {
    return <View style={styles.tableRow}>{childNodes}</View>;
  }
  if (tag === 'th') {
    return (
      <View style={[styles.tableCell, styles.tableHeaderCell]}>
        <Text style={[styles.tableHeaderText, { fontFamily: 'Manrope_400Regular',
    fontSize: 12 * context.fontScale }]}>
          {children.map((child) => flattenText(child)).join('').trim()}
        </Text>
      </View>
    );
  }
  if (tag === 'td') {
    return <View style={styles.tableCell}>{childNodes}</View>;
  }
  if (tag === 'option') return null;

  if (tag === 'ul' || tag === 'ol') return <View style={styles.list}>{childNodes}</View>;

  const isCard = classes.has('card') || classes.has('panel') ||
    classes.has('stat-card') || classes.has('section-card');
  const isDashboard = classes.has('admin-mobile-dashboard');
  const isGrid = classes.has('grid') || classes.has('dashboard-action-grid') ||
    classes.has('recommended-seva-grid') || classes.has('admin-overview-grid') ||
    classes.has('admin-management-buttons') || classes.has('dashboard-actions');
  if (classes.has('admin-activity-list')) {
    return <ExpandableSection compact={context.compact} itemCount={children.length}>{childNodes}</ExpandableSection>;
  }

  return (
    <View style={[
      styles.section,
      isDashboard && styles.adminDashboard,
      isCard && styles.card,
      context.compact && isCard && styles.cardCompact,
      context.compact && styles.compactSection,
      isGrid && styles.grid,
      classes.has('dashboard-welcome-strip') && styles.welcomeStrip,
      classes.has('dashboard-brand') && styles.dashboardBrand,
      classes.has('dashboard-greeting') && styles.dashboardGreeting,
      classes.has('dashboard-actions') && styles.dashboardActions,
      context.compact && classes.has('dashboard-welcome-strip') && styles.welcomeStripCompact,
      classes.has('section-heading-row') && styles.sectionHeadingRow,
      classes.has('admin-upcoming-item') && styles.listItem,
      classes.has('admin-activity-item') && styles.listItem,
      classes.has('empty-state') && styles.emptyState,
      classes.has('dashboard-quick-actions') && styles.quickActions,
      classes.has('dashboard-stat-grid') && styles.statGrid,
      context.compact && isGrid && styles.gridCompact,
    ]}>
      {isGrid
        ? children.map((child, index) => (
            <View key={`grid-cell-${index}`} style={[styles.gridCell, context.compact && styles.gridCellCompact]}>
              <RenderNode context={context} node={child} onSubmit={onSubmit} />
            </View>
          ))
        : childNodes}
    </View>
  );
}

function ExpandableSection({
  children,
  compact,
  itemCount,
}: {
  children: ReactNode[];
  compact: boolean;
  itemCount: number;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <View style={styles.expandableSection}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((current) => !current)}
        style={styles.expandableTrigger}
      >
        <Text style={styles.expandableTriggerText}>
          {expanded ? 'Hide recent activity' : `Read recent activity · ${itemCount} updates`}
        </Text>
        <Text style={styles.expandableChevron}>{expanded ? '⌃' : '⌄'}</Text>
      </Pressable>
      {expanded ? (
        <View style={[styles.expandableContent, compact && styles.expandableContentCompact]}>
          {children}
        </View>
      ) : null}
    </View>
  );
}

function MobileForm({
  attrs,
  children,
  context: parentContext,
  onSubmit,
}: {
  attrs: Record<string, string>;
  children: MobileMarkupNode[];
  context: RenderContext;
  onSubmit: Props['onSubmit'];
}) {
  const [fields, setFields] = useState<Fields>(() => initialFormFields(children));
  const context: RenderContext = {
    fields,
    setField: (name, value) => setFields((current) => ({ ...current, [name]: value })),
    submit: () => {
      void onSubmit(attrs.action || '', attrs.method || 'get', fields);
    },
    onNavigate: parentContext.onNavigate,
    onOpenExternal: parentContext.onOpenExternal,
    fontScale: parentContext.fontScale,
    translated: parentContext.translated,
    compact: parentContext.compact,
  };
  return (
    <View style={styles.form}>
      {children.map((child, index) => (
        <RenderNode context={context} key={`form-${index}`} node={child} onSubmit={onSubmit} />
      ))}
    </View>
  );
}

function initialFormFields(nodes: MobileMarkupNode[]): Fields {
  const fields: Fields = {};
  const visit = (node: MobileMarkupNode) => {
    if (typeof node === 'string') return;
    const { tag, attrs, children } = node;
    const name = attrs.name;
    const type = (attrs.type || 'text').toLowerCase();
    if (tag === 'input' && name && type !== 'hidden') {
      if (type === 'checkbox' || type === 'radio') {
        if (attrs.checked !== undefined) {
          const current = fields[name];
          const selected = Array.isArray(current) ? current : current ? [current] : [];
          fields[name] = [...selected, attrs.value || 'on'];
        }
      } else if (attrs.value !== undefined) {
        fields[name] = attrs.value;
      }
    } else if (tag === 'select' && name) {
      const options = children.filter(
        (child): child is Exclude<MobileMarkupNode, string> =>
          typeof child !== 'string' && child.tag === 'option',
      );
      const selected = options.find((option) => option.attrs.selected !== undefined) || options[0];
      if (selected) fields[name] = selected.attrs.value || selected.children.map(flattenText).join('');
    } else if (tag === 'textarea' && name) {
      fields[name] = children.map(flattenText).join('');
    }
    for (const child of children) visit(child);
  };
  for (const node of nodes) visit(node);
  return fields;
}

function FieldInput({
  attrs,
  context,
  multiline,
}: {
  attrs: Record<string, string>;
  context: RenderContext;
  multiline: boolean;
}) {
  const name = attrs.name;
  if (!name) return null;
  const type = (attrs.type || (multiline ? 'text' : 'text')).toLowerCase();
  const value = typeof context.fields[name] === 'string' ? context.fields[name] as string : '';
  if (type === 'hidden') return null;
  if (type === 'checkbox' || type === 'radio') {
    const stored = context.fields[name];
    const checkedValues = Array.isArray(stored) ? stored : typeof stored === 'string' ? [stored] : [];
    const choice = attrs.value || 'on';
    const checked = checkedValues.includes(choice) || (!checkedValues.length && attrs.checked !== undefined);
    return (
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        onPress={() => {
          if (type === 'radio') context.setField(name, choice);
          else context.setField(name, checked ? checkedValues.filter((item) => item !== choice) : [...checkedValues, choice]);
        }}
        style={styles.choice}
      >
        <Text style={[styles.body, { fontFamily: 'Manrope_400Regular',
    fontSize: 14 * context.fontScale }]}>
          {checked ? '☑' : '☐'} {translateText(attrs.placeholder || choice, context.translated)}
        </Text>
      </Pressable>
    );
  }
  return (
    <TextInput
      autoCapitalize="none"
      keyboardType={type === 'number' ? 'decimal-pad' : type === 'date' || type === 'time' ? 'default' : 'default'}
      multiline={multiline}
      onChangeText={(text) => context.setField(name, text)}
      placeholder={attrs.placeholder || name.replace(/_/g, ' ')}
      placeholderTextColor="#9fa8bd"
      secureTextEntry={type === 'password'}
      style={[styles.input, { fontFamily: 'Manrope_400Regular',
    fontSize: 15 * context.fontScale }, multiline && styles.multiline]}
      value={value}
    />
  );
}

function SelectInput({
  attrs,
  children,
  context,
}: {
  attrs: Record<string, string>;
  children: MobileMarkupNode[];
  context: RenderContext;
}) {
  if (!attrs.name) return null;
  const options = children.filter(
    (child): child is Exclude<MobileMarkupNode, string> =>
      typeof child !== 'string' && child.tag === 'option',
  );
  const current = context.fields[attrs.name];
  return (
    <View style={styles.options}>
      {options.map((option, index) => {
        const value = option.attrs.value || option.children.map(flattenText).join('');
        const selected = current === value || (!current && option.attrs.selected !== undefined);
        return (
          <Pressable
            key={`${value}-${index}`}
            onPress={() => context.setField(attrs.name as string, value)}
            style={[styles.choice, selected && styles.selectedChoice]}
          >
            <Text style={[styles.body, { fontFamily: 'Manrope_400Regular',
    fontSize: 14 * context.fontScale }]}>
              {translateText(option.children.map((child) => flattenText(child)).join(''), context.translated)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function flattenText(node: MobileMarkupNode): string {
  if (typeof node === 'string') return removeEmoji(node);
  return node.children.map(flattenText).join('');
}

function removeEmoji(value: string): string {
  return value.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '').replace(/\s{2,}/g, ' ').trim();
}

const punjabi = new Map([
  ['Dashboard', 'ਡੈਸ਼ਬੋਰਡ'],
  ['Manage Seva', 'ਸੇਵਾ ਪ੍ਰਬੰਧਨ'],
  ['Manage Paath', 'ਪਾਠ ਪ੍ਰਬੰਧਨ'],
  ['Manage Pantry', 'ਪੈਂਟਰੀ ਪ੍ਰਬੰਧਨ'],
  ['Manage Events', 'ਸਮਾਗਮ ਪ੍ਰਬੰਧਨ'],
  ['Activity Log', 'ਗਤੀਵਿਧੀ ਲੌਗ'],
  ['My Calendar', 'ਮੇਰਾ ਕੈਲੰਡਰ'],
  ['Community Impact', "ਭਾਈਚਾਰੇ 'ਤੇ ਪ੍ਰਭਾਵ"],
  ['Login', 'ਲਾਗ ਇਨ'],
  ['Register', 'ਰਜਿਸਟਰ ਕਰੋ'],
  ['Create Account', 'ਖਾਤਾ ਬਣਾਓ'],
  ['Seva Opportunities', 'ਸੇਵਾ ਦੇ ਮੌਕੇ'],
  ['Seva', 'ਸੇਵਾ'],
  ['Paath', 'ਪਾਠ'],
  ['Pantry', 'ਪੈਂਟਰੀ'],
  ['Events', 'ਸਮਾਗਮ'],
  ['Profile', 'ਪ੍ਰੋਫ਼ਾਈਲ'],
  ['Notifications', 'ਸੂਚਨਾਵਾਂ'],
  ['Search', 'ਖੋਜੋ'],
  ['Submit', 'ਜਮ੍ਹਾਂ ਕਰੋ'],
  ['Save', 'ਸੇਵ ਕਰੋ'],
  ['Cancel', 'ਰੱਦ ਕਰੋ'],
  ['Close', 'ਬੰਦ ਕਰੋ'],
  ['Delete', 'ਮਿਟਾਓ'],
  ['Date', 'ਤਾਰੀਖ'],
  ['Time', 'ਸਮਾਂ'],
  ['Location', 'ਸਥਾਨ'],
  ['Status', 'ਸਥਿਤੀ'],
]);

function translateText(value: string, translated: boolean) {
  return translated ? punjabi.get(value) || value : value;
}

const styles = StyleSheet.create({
  content: {
    width: '100%',
    maxWidth: 1180,
    alignSelf: 'center',
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 48,
  },
  contentCompact: {
    paddingHorizontal: 18,
    paddingTop: 0,
    paddingBottom: 24,
  },
  adminDashboardContent: {
    paddingBottom: 0,
  },
  section: {
    marginBottom: 7,
    minWidth: 0,
    width: '100%',
  },
  expandableSection: {
    marginTop: 5,
  },
  expandableTrigger: {
    minHeight: 43,
    borderRadius: 11,
    paddingHorizontal: 13,
    paddingVertical: 10,
    backgroundColor: 'rgba(215,168,62,0.09)',
    borderWidth: 1,
    borderColor: 'rgba(215,168,62,0.28)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  expandableTriggerText: {
    fontFamily: 'Manrope_400Regular',
    color: '#ffe7a1',
    fontSize: 13,
    fontWeight: '800',
  },
  expandableChevron: {
    fontFamily: 'Manrope_400Regular',
    color: '#ffe7a1',
    fontSize: 20,
    fontWeight: '700',
    marginLeft: 10,
  },
  expandableContent: {
    paddingTop: 8,
  },
  expandableContentCompact: {
    paddingTop: 5,
  },
  adminDashboard: {
    paddingTop: 8,
    paddingHorizontal: 0,
    paddingBottom: 0,
    minHeight: '100%',
    backgroundColor: 'transparent',
  },
  dashboardBrand: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 6,
    paddingBottom: 18,
    backgroundColor: 'transparent',
  },
  dashboardBrandTitle: {
    fontFamily: 'Manrope_700Bold',
    color: '#f5c66b',
    fontSize: 29,
    fontWeight: '800',
    letterSpacing: 0.3,
    textAlign: 'center',
    marginTop: 2,
    marginBottom: 0,
  },
  dashboardBrandMark: {
    fontFamily: 'Manrope_400Regular',
    color: '#f7d27f',
    fontSize: 62,
    lineHeight: 70,
    fontWeight: '700',
    textAlign: 'center',
    textShadowColor: 'rgba(239,187,82,0.5)',
    textShadowRadius: 15,
  },
  dashboardGreeting: {
    paddingHorizontal: 8,
    paddingTop: 4,
    paddingBottom: 15,
    backgroundColor: 'transparent',
  },
  dashboardGreetingKicker: {
    fontFamily: 'Manrope_700Bold',
    color: '#f4c86b',
    fontSize: 21,
    fontWeight: '600',
    marginBottom: 4,
    textShadowColor: 'rgba(244,190,75,0.24)',
    textShadowRadius: 9,
  },
  dashboardBlessing: {
    fontFamily: 'Manrope_400Regular',
    color: '#f2c96e',
    fontSize: 15,
    fontWeight: '600',
    marginTop: 9,
    textShadowColor: 'rgba(244,190,75,0.20)',
    textShadowRadius: 7,
  },
  dashboardActions: {
    flexDirection: 'column',
    gap: 8,
    paddingBottom: 0,
    backgroundColor: 'transparent',
  },
  dashboardActionCard: {
    minHeight: 84,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 20,
    backgroundColor: 'rgba(7,19,39,0.76)',
    borderColor: 'rgba(255,220,145,0.58)',
    borderWidth: 1,
    shadowColor: '#e9bd68',
    shadowOpacity: 0.10,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  dashboardActionIcon: {
    fontFamily: 'Manrope_400Regular',
    color: '#f9d47f',
    backgroundColor: 'rgba(215,168,62,0.19)',
    overflow: 'hidden',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 32,
    lineHeight: 43,
    marginRight: 17,
    minWidth: 58,
    textAlign: 'center',
    textShadowColor: 'rgba(255,218,130,0.18)',
    textShadowRadius: 3,
  },
  dashboardActionText: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'column',
    justifyContent: 'center',
    alignItems: 'flex-start',
    paddingLeft: 2,
    paddingRight: 8,
  },
  dashboardActionLabel: {
    fontFamily: 'Manrope_700Bold',
    color: '#fbfaf7',
    fontSize: 17,
    fontWeight: '700',
    flex: 1,
    letterSpacing: 0.1,
    marginBottom: 6,
  },
  dashboardActionArrow: {
    fontFamily: 'Manrope_400Regular',
    color: '#f6cc74',
    fontSize: 32,
    paddingHorizontal: 5,
    textShadowColor: 'rgba(255,215,125,0.18)',
    textShadowRadius: 3,
  },
  card: {
    backgroundColor: 'rgba(10,24,47,0.84)',
    borderColor: 'rgba(232,190,103,0.30)',
    borderWidth: 1,
    borderRadius: 18,
    marginBottom: 13,
    padding: 17,
    shadowColor: '#000000',
    shadowOpacity: 0.14,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'stretch',
    columnGap: 12,
    rowGap: 12,
  },
  gridCell: {
    flexGrow: 1,
    flexBasis: 260,
    minWidth: 0,
    maxWidth: '100%',
  },
  gridCompact: {
    flexDirection: 'column',
    gap: 9,
  },
  gridCellCompact: {
    flexBasis: 'auto',
    flexGrow: 0,
    width: '100%',
  },
  compactSection: {
    minWidth: 0,
    maxWidth: '100%',
  },
  cardCompact: {
    padding: 14,
    borderRadius: 15,
    marginBottom: 10,
    backgroundColor: 'rgba(10,24,47,0.86)',
    borderColor: 'rgba(232,190,103,0.27)',
  },
  welcomeStripCompact: {
    padding: 15,
    borderRadius: 15,
    gap: 10,
  },
  headingCompact: {
    lineHeight: 30,
    letterSpacing: -0.35,
  },
  subheadingCompact: {
    lineHeight: 23,
  },
  statGrid: {
    marginTop: 14,
    marginBottom: 18,
  },
  welcomeStrip: {
    flexDirection: 'column',
    alignItems: 'stretch',
    justifyContent: 'center',
    gap: 14,
    backgroundColor: 'rgba(215,168,62,0.09)',
    borderColor: 'rgba(215,168,62,0.30)',
    borderWidth: 1,
    borderRadius: 20,
    padding: 22,
    marginBottom: 18,
  },
  quickActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 9,
    marginVertical: 10,
  },
  actionCard: {
    backgroundColor: 'rgba(10,24,47,0.78)',
    borderColor: 'rgba(255,220,145,0.52)',
    borderWidth: 1,
    borderRadius: 17,
    padding: 17,
    marginBottom: 12,
    minWidth: 0,
    shadowColor: '#d7a83e',
    shadowOpacity: 0.16,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 5 },
    elevation: 4,
  },
  linkCard: {
    alignSelf: 'stretch',
    marginBottom: 10,
  },
  statCard: {
    borderColor: 'rgba(215,168,62,0.25)',
    backgroundColor: 'rgba(215,168,62,0.07)',
  },
  sectionHeadingRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 12,
  },
  list: {
    marginVertical: 6,
    paddingLeft: 8,
  },
  listItemText: {
    paddingVertical: 3,
  },
  listItem: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(190,204,229,0.12)',
    paddingVertical: 12,
  },
  emptyState: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(215,168,62,0.30)',
    borderRadius: 15,
    padding: 20,
    backgroundColor: 'rgba(9,22,42,0.72)',
  },
  form: {
    backgroundColor: 'rgba(9,22,42,0.82)',
    borderColor: 'rgba(232,190,103,0.28)',
    borderWidth: 1,
    borderRadius: 16,
    marginBottom: 13,
    padding: 15,
  },
  heading: {
    fontFamily: 'Manrope_700Bold',
    color: '#fffaf0',
    fontSize: 29,
    fontWeight: '800',
    letterSpacing: -0.45,
    marginBottom: 9,
    lineHeight: 36,
  },
  subheading: {
    fontFamily: 'Manrope_700Bold',
    color: '#f2d18b',
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: 0.1,
    marginBottom: 8,
    lineHeight: 25,
  },
  sectionHeading: {
    marginTop: 4,
  },
  eyebrow: {
    fontFamily: 'Manrope_400Regular',
    color: '#e2bd70',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.45,
    marginBottom: 6,
  },
  stat: {
    fontFamily: 'Manrope_400Regular',
    color: '#ffe7a1',
    fontSize: 32,
    fontWeight: '800',
    lineHeight: 40,
    marginTop: 5,
  },
  smallText: {
    fontFamily: 'Manrope_400Regular',
    color: '#9eabc4',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  strong: {
    fontFamily: 'Manrope_400Regular',
    fontWeight: '800',
    color: '#ffffff',
  },
  emphasis: {
    fontFamily: 'Manrope_400Regular',
    fontStyle: 'italic',
    color: '#f4e6bf',
  },
  body: {
    fontFamily: 'Manrope_400Regular',
    color: '#e5eaf3',
    fontSize: 14,
    lineHeight: 22,
    letterSpacing: 0.08,
    marginTop: 4,
    marginBottom: 6,
  },
  muted: {
    fontFamily: 'Manrope_400Regular',
    color: '#aebbd0',
    fontSize: 13,
    lineHeight: 20,
  },
  link: {
    fontFamily: 'Manrope_400Regular',
    color: '#ffe7a1',
    fontSize: 14,
    fontWeight: '800',
    paddingVertical: 5,
  },
  label: {
    marginTop: 9,
    marginBottom: 4,
  },
  input: {
    fontFamily: 'Manrope_400Regular',
    backgroundColor: 'rgba(5,16,34,0.72)',
    borderColor: 'rgba(210,222,242,0.20)',
    borderWidth: 1,
    borderRadius: 12,
    color: '#f8fafc',
    fontSize: 15,
    minHeight: 47,
    marginTop: 5,
    marginBottom: 9,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  multiline: {
    minHeight: 96,
    textAlignVertical: 'top',
  },
  button: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: '#d9ad55',
    borderColor: '#f0d28e',
    borderWidth: 1,
    borderRadius: 11,
    justifyContent: 'center',
    marginTop: 9,
    minHeight: 43,
    paddingHorizontal: 18,
    shadowColor: '#000000',
    shadowOpacity: 0.12,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  buttonText: {
    fontFamily: 'Manrope_400Regular',
    color: '#111827',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  pressed: {
    opacity: 0.75,
  },
  options: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginVertical: 5,
  },
  choice: {
    backgroundColor: 'rgba(14,30,54,0.78)',
    borderColor: 'rgba(226,235,255,0.16)',
    borderWidth: 1,
    borderRadius: 9,
    marginRight: 7,
    marginBottom: 7,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  selectedChoice: {
    backgroundColor: 'rgba(215,168,62,0.2)',
    borderColor: '#d7a83e',
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.1)',
    marginVertical: 10,
  },
  tableScroll: {
    width: '100%',
    marginVertical: 8,
  },
  dataTable: {
    minWidth: 900,
    borderWidth: 1,
    borderColor: 'rgba(232,190,103,0.34)',
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: 'rgba(7,18,37,0.94)',
    shadowColor: '#000000',
    shadowOpacity: 0.16,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(226,235,255,0.22)',
    minHeight: 58,
  },
  tableCell: {
    width: 128,
    minHeight: 58,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRightWidth: 1,
    borderRightColor: 'rgba(226,235,255,0.2)',
  },
  tableHeaderCell: {
    backgroundColor: 'rgba(215,168,62,0.15)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(215,168,62,0.58)',
  },
  tableHeaderText: {
    fontFamily: 'Manrope_400Regular',
    color: '#f3d58b',
    fontWeight: '800',
    letterSpacing: 0.35,
  },
});
