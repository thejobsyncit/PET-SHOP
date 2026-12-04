import React, { useEffect, useState, useMemo, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate, useSearchParams, useLocation, Link } from 'react-router-dom';
import {
  User, MapPin, ClipboardList, ShoppingBag, Plus, Trash2, CircleCheck,
  ShieldAlert, Clock, LogOut, Heart, HeartHandshake, ShieldCheck, MessageSquare, Phone,
  ExternalLink, Check, AlertCircle, ArrowRight, Sparkles, Filter, ChevronRight,
  Truck, Calendar, Eye, EyeOff, Lock, KeyRound, Download, FileText, Printer, X, Settings
} from 'lucide-react';
import ProfileSettingsView from '../../components/common/ProfileSettingsView.jsx';
import { 
  fetchProfile, 
  updateProfile, 
  addUserAddress, 
  removeUserAddress, 
  logout,
  mergeUserAddresses
} from '../../store/slices/authSlice.js';
import { 
  getUserAdoptionApplications, 
  getGuardianListedPets, 
  getGuardianAdoptionApplications, 
  updateAdoptionApplicationStatus 
} from '../../data/adoptionPetsData.js';
import { 
  getUserTransportEnquiries, 
  getUserTransportBookings,
  getUserAllRelocationRequests,
  getStoredTransportEnquiries,
  saveTransportEnquiry
} from '../../data/transportData.js';
import { getStoredGroomingBookings } from '../../data/groomingData.js';
import { getStoredHostelBookings } from '../../data/hostelData.js';
import { getStoredWalkingBookings } from '../../data/walkingData.js';
import { getStoredTrainingBookings } from '../../data/trainingData.js';
import { getVetAppointments } from '../../data/veterinaryData.js';
import { getStoredPetOrders } from '../../data/classifiedsData.js';
import { apiRequest } from '../../services/api.js';
import toast from 'react-hot-toast';
import LogoutConfirmModal from '../../components/ui/LogoutConfirmModal.jsx';
import { getActiveUserMembership } from '../../components/widgets/ServicePackageAccessModal.jsx';
import { downloadBill } from '../../utils/billGenerator.js';
import { getStoredUserPlans } from '../../services/subscriptionPlanService.js';

export const isTransportBooking = (b) => {
  if (!b) return false;
  const sType = String(b.serviceType || b.serviceCategory || '').toLowerCase();
  const pName = String(b.providerName || '').toLowerCase();
  const idStr = String(b.id || b._id || '').toUpperCase();
  return (
    sType.includes('transport') ||
    sType.includes('relocation') ||
    pName.includes('relocat') ||
    pName.includes('transport') ||
    idStr.startsWith('TRP') ||
    Boolean(b.relocationType) ||
    Boolean(b.departureCity) ||
    Boolean(b.destinationCity)
  );
};

const AccountDashboard = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  
  const { user, isAuthenticated, loading } = useSelector((state) => state.auth);
  
  // Navigation Tabs state
  const tabParam = searchParams.get('tab') || location.state?.activeTab;
  const [activeTab, setActiveTab] = useState(tabParam || 'profile');

  useEffect(() => {
    const requested = searchParams.get('tab') || location.state?.activeTab;
    if (requested && requested !== activeTab) {
      setActiveTab(requested);
    }
  }, [searchParams, location.state]);

  // Form Profile State
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [avatar, setAvatar] = useState('');

  // Dynamic user subscription plans
  const [userPlans, setUserPlans] = useState(() => getStoredUserPlans());
  useEffect(() => {
    const handlePlansUpdate = (e) => {
      if (e?.detail?.users) {
        setUserPlans(e.detail.users);
      } else {
        setUserPlans(getStoredUserPlans());
      }
    };
    window.addEventListener('subscription-plans-updated', handlePlansUpdate);
    return () => window.removeEventListener('subscription-plans-updated', handlePlansUpdate);
  }, []);

  const stdPlan = userPlans.find(p => p.id?.includes('standard') || !p.popular) || userPlans[0];
  const vipPlan = userPlans.find(p => p.id?.includes('vip') || p.popular) || userPlans[1] || userPlans[0];
  const stdPrice = stdPlan?.basePrice ?? 100;
  const vipPrice = vipPlan?.basePrice ?? 499;

  // Password Change Fields
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [currentPasswordError, setCurrentPasswordError] = useState('');
  const [newPasswordError, setNewPasswordError] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isUpdatingProfile, setIsUpdatingProfile] = useState(false);

  const validateNewPassword = (pwd, currPwd = currentPassword) => {
    if (!pwd) return '';
    if (currPwd && pwd === currPwd) return 'New password cannot be the same as your current password *';
    if (pwd.length < 6) return 'Password must be at least 6 characters *';
    if (pwd.length > 10) return 'Password total length must not exceed 10 characters *';
    if (!/[A-Z]/.test(pwd)) return 'Must contain at least 1 capital letter (A-Z) *';
    if (!/[a-z]/.test(pwd)) return 'Must contain at least 1 small letter (a-z) *';
    if (!/[0-9]/.test(pwd)) return 'Must contain at least 1 number (0-9) *';
    if (!/[!@#$%^&*(),.?":{}|<>\-_+=[\]\\/~`]/.test(pwd)) return 'Must contain at least 1 special character (!@#$%^&*) *';
    return '';
  };

  // Form Address State
  const [addrName, setAddrName] = useState('');
  const [addrPhone, setAddrPhone] = useState('');
  const [addrStreet, setAddrStreet] = useState('');
  const [addrCity, setAddrCity] = useState('');
  const [addrState, setAddrState] = useState('');
  const [addrZip, setAddrZip] = useState('');
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  // Authoritative, deduplicated addresses strictly scoped to the current user session
  const displayedAddresses = useMemo(() => {
    const list = Array.isArray(user?.addresses) ? user.addresses : [];
    const emailKey = (user?.email || '').toLowerCase().trim();
    const userIdKey = String(user?._id || user?.id || '').trim();
    let cached = [];

    if (typeof localStorage !== 'undefined') {
      // Clean up any stale global address leak
      try {
        localStorage.removeItem('joshpetshub_addresses_backup');
      } catch (_) {}

      // Strictly check only this user's specific email and ID keys (never shared phone or global keys)
      const keysToCheck = [
        emailKey && `joshpetshub_addresses_${emailKey}`,
        userIdKey && `joshpetshub_addresses_${userIdKey}`
      ].filter(Boolean);

      for (const k of keysToCheck) {
        try {
          const raw = localStorage.getItem(k);
          if (raw) {
            const arr = JSON.parse(raw);
            if (Array.isArray(arr)) cached.push(...arr);
          }
        } catch (_) {}
      }

      try {
        const regUsers = JSON.parse(localStorage.getItem('joshpetshub_registered_users') || '[]');
        const regMatch = regUsers.find(u => 
          (emailKey && u.email && u.email.toLowerCase().trim() === emailKey) ||
          (userIdKey && (String(u._id) === userIdKey || String(u.id) === userIdKey))
        );
        if (Array.isArray(regMatch?.addresses)) {
          cached.push(...regMatch.addresses);
        }
      } catch (_) {}
    }

    return mergeUserAddresses(list, cached, emailKey);
  }, [user?.addresses, user?.email, user?._id, user?.id]);

  // History logs states
  const [orders, setOrders] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Adoption applications & listed pets states
  const [userAdoptionApps, setUserAdoptionApps] = useState([]);
  const [userMatingProposals, setUserMatingProposals] = useState([]);
  const [guardianPets, setGuardianPets] = useState([]);
  const [guardianApps, setGuardianApps] = useState([]);

  // Transport relocation enquiries states
  const [userTransportEnquiries, setUserTransportEnquiries] = useState([]);
  const [showNewRelocationModal, setShowNewRelocationModal] = useState(false);
  const [relocPetName, setRelocPetName] = useState('');
  const [relocPetSpecies, setRelocPetSpecies] = useState('Dog');
  const [relocPetBreed, setRelocPetBreed] = useState('');
  const [relocPetAge, setRelocPetAge] = useState('');
  const [relocPetWeight, setRelocPetWeight] = useState('');
  const [relocType, setRelocType] = useState('Inter-State Relocation');
  const [relocDepCity, setRelocDepCity] = useState('');
  const [relocDestCity, setRelocDestCity] = useState('');
  const [relocDate, setRelocDate] = useState('');
  const [relocMode, setRelocMode] = useState('Road AC Pet Cab');
  const [relocContactName, setRelocContactName] = useState('');
  const [relocContactPhone, setRelocContactPhone] = useState('');
  const [relocNote, setRelocNote] = useState('');
  const [isSubmittingRelocation, setIsSubmittingRelocation] = useState(false);

  // Service Membership state for 199 and 499 package indications
  const [membership, setMembership] = useState(() => {
    return getActiveUserMembership(user);
  });
  const [showBillModal, setShowBillModal] = useState(false);

  const handleDownloadMembershipBill = async (m = membership) => {
    if (!m) {
      toast.error('No active payment bill found');
      return;
    }

    // Strictly verify payment was completed with a genuine transaction ID and positive paid amount
    const invNo = String(m.transactionId || '').trim();
    const isPaid = (m.paymentStatus === 'PAID' || m.paymentStatus === 'Paid') && Number(m.totalPaid) > 0;
    const mEmail = (m.userEmail || '').trim().toLowerCase();
    const uEmail = (user?.email || '').trim().toLowerCase();

    if (!isValidPaidMembership || !isPaid || !invNo || invNo === 'TXN-ACTIVE' || invNo === 'TXN_PET_69033320' || invNo === 'UNPAID' || invNo === 'FREE' || m.status !== 'ACTIVE' || !mEmail || !uEmail || mEmail !== uEmail) {
      toast.error('No verified payment record found for this subscription. Please complete payment first.');
      return;
    }

    const invDate = m.activatedAt ? new Date(m.activatedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    const base = m.basePrice || (m.tier === 'VIP' ? 499 : 199);
    const cgst = Number((base * 0.09).toFixed(2));
    const sgst = Number((base * 0.09).toFixed(2));
    const total = Number((base * 1.18).toFixed(2));
    const pkg = m.packageName || (m.tier === 'VIP' ? 'VIP All-Access & Priority Pass' : 'Standard Service Access Pass');
    const payMode = m.paymentMethod || 'UPI';

    const success = await downloadBill({
      invoiceNumber: invNo,
      invoiceTitle: 'TAX INVOICE',
      invoiceDate: invDate,
      statusText: '✓ PAYMENT COMPLETED',
      customer: {
        name: user?.name || 'Valued Member',
        email: user?.email || '',
        phone: user?.mobile ? `${user?.mobileCountryCode || '+91'} ${user?.mobile}` : '',
      },
      payment: {
        method: payMode,
        validity: '1 Year Unlimited Pass',
      },
      items: [
        {
          name: pkg,
          description: 'Annual verified service provider direct connect & priority booking pass',
          sacOrHsn: '998399',
          amount: base,
        }
      ],
      totals: {
        baseAmount: base,
        cgst: cgst,
        sgst: sgst,
        total: total,
      }
    });

    if (success) {
      toast.success('Payment bill downloaded successfully');
    } else {
      toast.error('Could not download payment bill');
    }
  };

  const handleDownloadOrderBill = async (order) => {
    if (!order) return;
    const invNo = order.trackingNumber || `ORD-${order._id?.slice(-8) || Date.now()}`;
    const invDate = order.createdAt ? new Date(order.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    const total = order.pricing?.total || order.total || 0;
    const baseSubtotal = Number((total / 1.18).toFixed(2));
    const cgst = Number((baseSubtotal * 0.09).toFixed(2));
    const sgst = Number((baseSubtotal * 0.09).toFixed(2));

    const rawItems = order.orderItems || order.order_items || [];
    const items = rawItems.map((it) => ({
      name: it.name || (it.breed ? `${it.breed} (${it.petType || 'Pet'})` : 'Pet Item'),
      quantity: it.quantity || 1,
      sacOrHsn: order.orderType === 'PET_PURCHASE' ? 'PET-ACQ / LIVE-ANIMAL' : 'HSN: 2309',
      amount: (it.price || 0) * (it.quantity || 1),
    }));

    const isPetOrder = order.orderType === 'PET_PURCHASE' || order.orderType === 'PET';
    const success = await downloadBill({
      invoiceNumber: invNo,
      invoiceTitle: isPetOrder ? 'TAX INVOICE / PET ACQUISITION RECEIPT' : 'TAX INVOICE / ORDER RECEIPT',
      invoiceDate: invDate,
      statusText: order.shippingStatus === 'Delivered' ? '✓ ORDER DELIVERED' : '✓ PAYMENT CONFIRMED',
      customer: {
        name: user?.name || order.shippingAddress?.fullName || 'Valued Pet Parent',
        email: user?.email || order.buyerEmail || order.userEmail || '',
        phone: user?.mobile ? `${user?.mobileCountryCode || '+91'} ${user?.mobile}` : (order.shippingAddress?.phone || ''),
        address: order.shippingAddress ? `${order.shippingAddress.streetAddress || ''}, ${order.shippingAddress.city || ''} ${order.shippingAddress.postalCode || ''}` : '',
      },
      payment: {
        method: order.paymentMethod || 'Prepaid Online',
        validity: 'Standard Delivery',
      },
      items: items.length > 0 ? items : [{ name: isPetOrder ? 'Verified Pet Purchase' : 'Pet Products Order', sacOrHsn: isPetOrder ? 'PET-ACQ' : 'HSN: 2309', amount: baseSubtotal }],
      totals: {
        baseAmount: baseSubtotal,
        cgst: cgst,
        sgst: sgst,
        total: total,
      }
    });

    if (success) {
      toast.success('Order invoice downloaded successfully');
    }
  };

  const handleDownloadBookingBill = async (booking) => {
    if (!booking) return;
    const bId = booking.id || booking._id || String(Date.now());
    const invNo = bId.startsWith('INV-') ? bId : `INV-${bId}`;
    const rawDate = booking.date || booking.bookingDate || booking.expectedDate || booking.travelDate || booking.createdAt;
    let invDate = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    if (rawDate) {
      const d = new Date(rawDate);
      if (!isNaN(d.getTime())) {
        invDate = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
      } else {
        invDate = String(rawDate);
      }
    }

    const fee = Number(booking.fee || booking.quoteAmount || booking.packagePrice || booking.totalAmount) || 0;
    const base = Number((fee / 1.18).toFixed(2));
    const cgst = Number((base * 0.09).toFixed(2));
    const sgst = Number((base * 0.09).toFixed(2));

    const isTransport = isTransportBooking(booking) || 
      booking.serviceType === 'Transport' || 
      Boolean(booking.relocationType) || 
      Boolean(booking.departureCity);

    const routeOrLocation = booking.departureCity && booking.destinationCity
      ? `${booking.departureCity} to ${booking.destinationCity}`
      : (booking.location || 'Doorstep / Transit Route');

    const petInfo = booking.petName 
      ? `Pet: ${booking.petName} (${booking.petSpecies || 'Pet'}${booking.petBreed ? ' - ' + booking.petBreed : ''})`
      : (booking.petSpecies ? `Species: ${booking.petSpecies}` : '');

    const success = await downloadBill({
      invoiceNumber: invNo,
      invoiceTitle: isTransport ? 'PET TRANSPORT & RELOCATION BILL' : 'SERVICE BOOKING RECEIPT',
      invoiceDate: invDate,
      statusText: (booking.paymentStatus === 'Paid' || booking.status === 'Confirmed' || booking.status === 'Completed') 
        ? 'PAYMENT COMPLETED' 
        : 'BOOKING CONFIRMED',
      customer: {
        name: user?.name || booking.userName || booking.customerName || booking.ownerName || 'Valued Client',
        email: user?.email || booking.userEmail || booking.customerEmail || '',
        phone: user?.mobile ? `${user?.mobileCountryCode || '+91'} ${user?.mobile}` : (booking.userPhone || booking.customerPhone || ''),
      },
      payment: {
        method: booking.paymentStatus === 'Paid' ? (booking.transactionId ? `Online (${booking.transactionId})` : 'Online / App') : 'Pay on Service / Verified Escrow',
        validity: `Travel / Service Date: ${invDate}${booking.timeSlot ? ' at ' + booking.timeSlot : ''}`,
      },
      items: [
        {
          name: isTransport 
            ? `Pet Relocation: ${booking.providerName || 'Josh Pets Hub Air & Road Pet Relocators'}`
            : `${booking.serviceType || 'Pet Service'} - Provider: ${booking.providerName || 'Josh Verified Partner'}`,
          description: `${routeOrLocation}${petInfo ? ' | ' + petInfo : ''}`,
          sacOrHsn: '998399',
          amount: base,
        }
      ],
      totals: {
        baseAmount: base,
        cgst: cgst,
        sgst: sgst,
        total: fee,
      }
    });

    if (success) {
      toast.success(isTransport ? 'Pet relocation bill (PDF) downloaded successfully' : 'Service receipt (PDF) downloaded successfully');
    }
  };

  useEffect(() => {
    const updateMem = () => {
      setMembership(getActiveUserMembership(user));
    };
    updateMem();

    const handleMemUpdate = (e) => {
      if (e?.detail) {
        const d = e.detail;
        const dEmail = (d?.userEmail || '').trim().toLowerCase();
        const uEmail = (user?.email || '').trim().toLowerCase();
        if (dEmail && uEmail && dEmail === uEmail) {
          setMembership(d);
        } else {
          updateMem();
        }
      } else {
        updateMem();
      }
    };
    window.addEventListener('user-membership-updated', handleMemUpdate);
    window.addEventListener('storage', handleMemUpdate);
    return () => {
      window.removeEventListener('user-membership-updated', handleMemUpdate);
      window.removeEventListener('storage', handleMemUpdate);
    };
  }, [user]);

  const contentPanelRef = useRef(null);

  const scrollToSection = (targetTab) => {
    requestAnimationFrame(() => {
      setTimeout(() => {
        const specificSection = document.getElementById(`section-${targetTab}`);
        const targetElement = specificSection || contentPanelRef.current || document.getElementById('dashboard-content-panel');
        if (targetElement) {
          const header = document.querySelector('header');
          const headerHeight = header ? header.getBoundingClientRect().height : 90;
          const elementPosition = targetElement.getBoundingClientRect().top;
          const offsetPosition = elementPosition + window.pageYOffset - (headerHeight + 20);
          window.scrollTo({
            top: Math.max(0, offsetPosition),
            behavior: 'smooth'
          });
        }
      }, 50);
    });
  };

  // Sync tab with URL search parameter
  useEffect(() => {
    if (tabParam) {
      setActiveTab(tabParam);
      scrollToSection(tabParam);
    } else {
      setActiveTab('profile');
    }
  }, [tabParam]);

  const handleTabChange = (newTab) => {
    setActiveTab(newTab);
    setSearchParams({ tab: newTab });
    scrollToSection(newTab);
  };

  useEffect(() => {
    if (!isAuthenticated) {
      const justLoggedOut = typeof sessionStorage !== 'undefined' && sessionStorage.getItem('joshpetshub_just_logged_out') === '1';
      if (justLoggedOut) {
        navigate('/', { replace: true });
      } else {
        navigate('/login', { replace: true, state: { from: location.pathname + location.search } });
      }
    } else if (user?.role === 'SERVICE_PROVIDER') {
      navigate('/provider-dashboard', { replace: true });
    } else {
      dispatch(fetchProfile());
      loadUserHistory();
      loadAdoptionData();
      loadTransportData();
      loadMatingData();
    }
  }, [isAuthenticated, user?.role, dispatch, navigate]);

  useEffect(() => {
    if (user) {
      setName(user.name || '');
      setEmail(user.email || '');
      setPhone(user.mobile || user.phone || '');
      setAvatar(user.avatar || user.profilePicture || '');
      loadAdoptionData();
      loadTransportData();
      loadMatingData();
      if (activeTab === 'orders') {
        loadUserHistory();
      }
    }
  }, [user, activeTab]);

  // Fetch fresh profile once when switching to addresses tab
  const prevTabRef = useRef(activeTab);
  useEffect(() => {
    if (activeTab === 'addresses' && prevTabRef.current !== 'addresses') {
      dispatch(fetchProfile());
    }
    prevTabRef.current = activeTab;
  }, [activeTab, dispatch]);

  useEffect(() => {
    const handleMatingEvents = () => {
      loadMatingData();
    };
    window.addEventListener('breeding-proposal-created', handleMatingEvents);
    window.addEventListener('breeding-proposal-updated', handleMatingEvents);
    window.addEventListener('storage', handleMatingEvents);
    return () => {
      window.removeEventListener('breeding-proposal-created', handleMatingEvents);
      window.removeEventListener('breeding-proposal-updated', handleMatingEvents);
      window.removeEventListener('storage', handleMatingEvents);
    };
  }, [user]);

  useEffect(() => {
    const handleOrderEvents = () => {
      loadUserHistory();
    };
    window.addEventListener('pet-order-created', handleOrderEvents);
    window.addEventListener('order-created', handleOrderEvents);
    return () => {
      window.removeEventListener('pet-order-created', handleOrderEvents);
      window.removeEventListener('order-created', handleOrderEvents);
    };
  }, [user]);

  useEffect(() => {
    loadTransportData();
  }, []);

  useEffect(() => {
    if (activeTab === 'transport-enquiries') {
      loadTransportData();
    }
  }, [activeTab]);

  useEffect(() => {
    const handleTransportEvent = () => {
      loadTransportData();
    };
    window.addEventListener('transport-enquiry-updated', handleTransportEvent);
    window.addEventListener('transport-enquiry-created', handleTransportEvent);
    window.addEventListener('transport-booking-created', handleTransportEvent);
    window.addEventListener('transport-booking-updated', handleTransportEvent);
    window.addEventListener('transport-relocation-created', handleTransportEvent);
    window.addEventListener('storage', handleTransportEvent);
    return () => {
      window.removeEventListener('transport-enquiry-updated', handleTransportEvent);
      window.removeEventListener('transport-enquiry-created', handleTransportEvent);
      window.removeEventListener('transport-booking-created', handleTransportEvent);
      window.removeEventListener('transport-booking-updated', handleTransportEvent);
      window.removeEventListener('transport-relocation-created', handleTransportEvent);
      window.removeEventListener('storage', handleTransportEvent);
    };
  }, [user]);

  useEffect(() => {
    const handleBookingEvents = () => {
      loadUserHistory();
    };
    window.addEventListener('service-booking-updated', handleBookingEvents);
    window.addEventListener('vet-data-updated', handleBookingEvents);
    window.addEventListener('grooming-booking-created', handleBookingEvents);
    window.addEventListener('hostel-booking-created', handleBookingEvents);
    window.addEventListener('walking-booking-created', handleBookingEvents);
    window.addEventListener('training-session-created', handleBookingEvents);
    window.addEventListener('transport-booking-created', handleBookingEvents);
    window.addEventListener('storage', handleBookingEvents);
    return () => {
      window.removeEventListener('service-booking-updated', handleBookingEvents);
      window.removeEventListener('vet-data-updated', handleBookingEvents);
      window.removeEventListener('grooming-booking-created', handleBookingEvents);
      window.removeEventListener('hostel-booking-created', handleBookingEvents);
      window.removeEventListener('walking-booking-created', handleBookingEvents);
      window.removeEventListener('training-session-created', handleBookingEvents);
      window.removeEventListener('transport-booking-created', handleBookingEvents);
      window.removeEventListener('storage', handleBookingEvents);
    };
  }, [user]);

  const isBookingOwnedByUser = (b, currentUser) => {
    if (!b || !currentUser) return false;
    const cId = String(currentUser.id || currentUser._id || '').trim();
    const cEmail = (currentUser.email || '').toLowerCase().trim();
    const cPhone = (currentUser.mobile || currentUser.phone) ? String(currentUser.mobile || currentUser.phone).replace(/\D/g, '').slice(-10) : '';

    const bUserId = String(b.userId || b.customerId || b.user_id || (typeof b.user === 'string' ? b.user : b.user?._id || b.user?.id) || '').trim();
    const bEmail = (b.userEmail || b.ownerEmail || b.customerEmail || b.email || b.user?.email || b.pet_details?.userEmail || '').toLowerCase().trim();
    const bPhone = (b.ownerPhone || b.userPhone || b.customerPhone || b.phone || b.mobile || b.pet_details?.userPhone)
      ? String(b.ownerPhone || b.userPhone || b.customerPhone || b.phone || b.mobile || b.pet_details?.userPhone).replace(/\D/g, '').slice(-10)
      : '';

    // Demo seeds, provider showcases (app-001..app-005, BOOK-801..BOOK-802, etc.) or bookings without clear customer ownership
    const bId = String(b.id || b._id || '');
    const isDemoOrSeed = b.isDemoSeed || bId.startsWith('app-') || bId.startsWith('BOOK-80') || bId === 'BOOK-836454' || bId === 'BOOK-401';
    if (isDemoOrSeed) {
      if (cEmail && bEmail && cEmail === bEmail) return true;
      if (cId && bUserId && bUserId !== 'usr-custom' && cId === bUserId) return true;
      return false;
    }

    // If both records specify an email address and they don't match, they belong to different accounts
    if (cEmail && bEmail && cEmail !== bEmail) return false;

    // If both records specify a valid user ID and they don't match, reject
    if (cId && cId !== 'usr-custom' && bUserId && bUserId !== 'usr-custom' && cId !== bUserId) return false;

    // Primary matches: User ID or Email (never share across accounts by phone number)
    if (cId && bUserId && bUserId !== 'usr-custom' && bUserId === cId) return true;
    if (cEmail && bEmail && bEmail === cEmail) return true;

    return false;
  };

  const isOrderOwnedByUser = (o, currentUser) => {
    if (!o || !currentUser) return false;
    const cId = String(currentUser.id || currentUser._id || '').trim();
    const cEmail = (currentUser.email || '').toLowerCase().trim();

    const oUserId = String(o.userId || o.user_id || o.user?._id || o.user?.id || (typeof o.user === 'string' ? o.user : '') || '').trim();
    const oEmail = (o.userEmail || o.buyerEmail || o.customerEmail || o.email || o.customer?.email || o.user?.email || '').toLowerCase().trim();

    if (cEmail && oEmail && cEmail !== oEmail) return false;
    if (cId && cId !== 'usr-custom' && oUserId && oUserId !== 'usr-custom' && cId !== oUserId) return false;

    if (cId && oUserId && oUserId !== 'usr-custom' && oUserId === cId) return true;
    if (cEmail && oEmail && oEmail === cEmail) return true;

    return false;
  };

  const loadTransportData = async () => {
    const activeUser = user || JSON.parse(localStorage.getItem('joshpetshub_user') || 'null');
    let localReqs = [];
    if (activeUser) {
      localReqs = getUserAllRelocationRequests(activeUser);
    }

    try {
      const qParams = new URLSearchParams();
      if (activeUser?.email) qParams.set('email', activeUser.email);
      if (activeUser?._id || activeUser?.id) qParams.set('userId', activeUser._id || activeUser.id);
      const bookingsData = await apiRequest(`/bookings/my?${qParams.toString()}`);
      if (bookingsData && bookingsData.success && Array.isArray(bookingsData.bookings)) {
        const transportBookings = bookingsData.bookings
          .filter(isTransportBooking)
          .filter((b) => isBookingOwnedByUser(b, activeUser))
          .map((b) => {
            const bId = b._id || b.id || `TRP-${Date.now().toString().slice(-6)}`;
            const locParts = (b.location || '').split('&').map((s) => s.trim());
            return {
              id: bId,
              _id: bId,
              requestType: 'booking',
              providerName: b.providerName || 'Josh Pets Hub Air & Road Pet Relocators',
              serviceType: b.serviceType || 'Transport',
              status: b.status || 'Confirmed',
              departureCity: b.departureCity || locParts[0] || 'Pickup Hub',
              destinationCity: b.destinationCity || locParts[1] || locParts[0] || 'Drop Destination',
              location: b.location || `${b.departureCity || 'City'} ➔ ${b.destinationCity || 'City'}`,
              expectedDate: b.date || b.bookingDate || 'Scheduled Date',
              bookingDate: b.date || b.bookingDate,
              timeSlot: b.timeSlot,
              petName: b.petName || b.petDetails?.name || 'Pet',
              petSpecies: b.petSpecies || b.petDetails?.species || 'Dog',
              petBreed: b.petBreed || b.petDetails?.breed || 'Domestic Companion',
              quoteAmount: b.fee || b.quoteAmount || 0,
              fee: b.fee || b.quoteAmount || 0,
              paymentStatus: b.paymentStatus || 'Paid',
              relocationType: b.relocationType || b.serviceCategory || 'Pet Relocation & Transport',
              providerReply: b.providerReply || `Booking confirmed! Assigned coordinator (${b.leadCoordinator || 'Logistics Lead'}) will coordinate pre-transit pickup for your pet.`,
              createdAt: b.createdAt || new Date().toISOString()
            };
          });

        const seen = new Set();
        const combined = [];
        for (const item of [...transportBookings, ...localReqs]) {
          const key = item.id || item._id;
          if (!seen.has(key)) {
            seen.add(key);
            combined.push(item);
          }
        }
        setUserTransportEnquiries(combined);
        return;
      }
    } catch (e) {
      console.warn('Could not fetch online transport bookings:', e);
    }

    setUserTransportEnquiries(localReqs);
  };

  const loadUserHistory = async () => {
    const activeUser = user || JSON.parse(localStorage.getItem('joshpetshub_user') || 'null');
    if (!activeUser) {
      setOrders([]);
      setPrescriptions([]);
      setBookings([]);
      return;
    }

    setHistoryLoading(true);
    try {
      let combinedOrders = [];
      try {
        const ordersData = await apiRequest('/orders/myorders');
        if (ordersData && ordersData.success && Array.isArray(ordersData.orders)) {
          combinedOrders = ordersData.orders.filter(o => isOrderOwnedByUser(o, activeUser));
        }
      } catch (err) {
        console.warn('Could not fetch online orders:', err);
      }

      // Merge local pet purchase orders & disk orders (strictly scoped to current user)
      try {
        const storedPetOrders = getStoredPetOrders(activeUser).filter(o => isOrderOwnedByUser(o, activeUser));
        const existingOrderIds = new Set(combinedOrders.map(o => (o._id || o.id)?.toString()));
        for (const petOrder of storedPetOrders) {
          const pId = (petOrder._id || petOrder.id)?.toString();
          if (!existingOrderIds.has(pId)) {
            combinedOrders.push(petOrder);
            existingOrderIds.add(pId);
          }
        }
      } catch (e) {
        console.warn('Error merging local pet orders:', e);
      }

      combinedOrders.sort((a, b) => new Date(b.createdAt || b.created_at || 0) - new Date(a.createdAt || a.created_at || 0));
      setOrders(combinedOrders);

      try {
        const prescData = await apiRequest('/prescriptions/my');
        if (prescData && prescData.success) {
          setPrescriptions(prescData.prescriptions || []);
        }
      } catch (e) {
        console.warn('Error fetching prescriptions:', e);
      }

      let combinedBookings = [];
      try {
        const qParams = new URLSearchParams();
        if (activeUser?.email) qParams.set('email', activeUser.email);
        if (activeUser?._id || activeUser?.id) qParams.set('userId', activeUser._id || activeUser.id);

        const bookingsData = await apiRequest(`/bookings/my?${qParams.toString()}`);
        if (bookingsData && bookingsData.success && Array.isArray(bookingsData.bookings)) {
          combinedBookings = bookingsData.bookings.filter((b) => isBookingOwnedByUser(b, activeUser));
        }
      } catch (e) {
        console.warn('Error fetching backend bookings:', e);
      }

      // Merge local grooming bookings
      try {
        const localGrooming = getStoredGroomingBookings().filter((b) => isBookingOwnedByUser(b, activeUser));
        const existingIds = new Set(combinedBookings.map(b => b.id || b._id));
        for (const b of localGrooming) {
          if (!existingIds.has(b.id || b._id)) {
            combinedBookings.push(b);
            existingIds.add(b.id || b._id);
          }
        }
      } catch (e) {
        console.warn('Error merging local grooming bookings:', e);
      }

      // Merge local vet consultation bookings
      try {
        const localVet = getVetAppointments();
        const existingIds = new Set(combinedBookings.map(b => b.id || b._id));

        for (const v of localVet) {
          const vId = v.id || v._id;
          if (existingIds.has(vId)) continue;

          if (isBookingOwnedByUser(v, activeUser)) {
            combinedBookings.push(v);
            existingIds.add(vId);
          }
        }
      } catch (e) {
        console.warn('Error merging local vet bookings:', e);
      }

      // Merge local hostel bookings
      try {
        const localHostel = getStoredHostelBookings();
        const existingIds = new Set(combinedBookings.map(b => b.id || b._id));
        for (const h of localHostel) {
          const hId = h.id || h._id;
          if (!existingIds.has(hId) && isBookingOwnedByUser(h, activeUser)) {
            combinedBookings.push({
              ...h,
              serviceType: 'Pet Hostel / Boarding',
              packageName: h.kennelType || h.packageName || 'Standard Stay Room',
              date: h.checkInDate || h.date,
              timeSlot: `${h.nights || 1} Night(s) Stay (${h.checkInDate} to ${h.checkOutDate})`,
              fee: h.totalPrice || h.totalAmount || h.fee || 2400
            });
            existingIds.add(hId);
          }
        }
      } catch (e) {
        console.warn('Error merging local hostel bookings:', e);
      }

      // Merge local walking bookings
      try {
        const localWalking = getStoredWalkingBookings();
        const existingIds = new Set(combinedBookings.map(b => b.id || b._id));
        for (const w of localWalking) {
          const wId = w.id || w._id;
          if (!existingIds.has(wId) && isBookingOwnedByUser(w, activeUser)) {
            combinedBookings.push({
              ...w,
              serviceType: 'Pet Walking & Fitness',
              packageName: w.packageName || 'Standard 30-Min Walk',
              date: w.bookingDate || w.date,
              timeSlot: w.bookingTime || w.timeSlot || 'Morning Stride',
              fee: w.packagePrice || w.fee || 299
            });
            existingIds.add(wId);
          }
        }
      } catch (e) {
        console.warn('Error merging local walking bookings:', e);
      }

      // Merge local training bookings
      try {
        const localTraining = getStoredTrainingBookings();
        const existingIds = new Set(combinedBookings.map(b => b.id || b._id));
        for (const t of localTraining) {
          const tId = t.id || t._id;
          if (!existingIds.has(tId) && isBookingOwnedByUser(t, activeUser)) {
            combinedBookings.push({
              ...t,
              serviceType: 'Pet Training & Behavior',
              packageName: t.packageName || t.programName || 'Training Course',
              date: t.startDate || t.date,
              timeSlot: t.timeSlot || 'Scheduled Session',
              fee: t.packagePrice || t.fee || 4999
            });
            existingIds.add(tId);
          }
        }
      } catch (e) {
        console.warn('Error merging local training bookings:', e);
      }

      // Merge local transport bookings
      try {
        const localTransport = getUserTransportBookings(activeUser);
        const existingIds = new Set(combinedBookings.map(b => b.id || b._id));
        for (const tp of localTransport) {
          const tpId = tp.id || tp._id;
          if (!existingIds.has(tpId) && isBookingOwnedByUser(tp, activeUser)) {
            combinedBookings.push({
              ...tp,
              serviceType: 'Pet Transport & Relocation',
              packageName: tp.packageName || tp.mode || 'Pet Relocation Transit',
              date: tp.bookingDate || tp.travelDate || tp.date,
              timeSlot: `${tp.originCity || 'Origin'} ➔ ${tp.destCity || 'Destination'}`,
              fee: tp.fareAmount || tp.packagePrice || tp.fee || 2499
            });
            existingIds.add(tpId);
          }
        }
      } catch (e) {
        console.warn('Error merging local transport bookings:', e);
      }

      // Normalize all bookings for guaranteed uniform structure in Service Bookings
      const normalizedBookings = combinedBookings.map((b) => {
        const bId = b._id || b.id || `BK-${Date.now().toString().slice(-6)}`;
        return {
          ...b,
          _id: bId,
          id: bId,
          serviceType: b.serviceType || (b.doctorName || b.doctorId ? 'Consult a Vet' : 'Pet Service'),
          providerName: b.providerName || b.doctorName || b.groomerName || 'Josh Verified Partner',
          location: b.location || b.clinicName || 'Clinic / In-Person',
          date: b.date || b.bookingDate || b.createdAt || new Date().toISOString(),
          timeSlot: b.timeSlot || b.bookingTimeSlot || 'Scheduled Slot',
          fee: Number(b.fee) || 0,
          paymentStatus: b.paymentStatus || (b.bookingMode === '24/7 Video Tele-Consult' ? 'Paid' : 'Pay at Clinic'),
          status: b.status || 'Confirmed'
        };
      });

      // Filter out pet transport / relocation bookings from general "Service Bookings"
      const serviceOnlyBookings = normalizedBookings.filter((b) => !isTransportBooking(b));
      setBookings(serviceOnlyBookings);

      // And ensure transport bookings are mapped into userTransportEnquiries as well!
      const transportBookings = normalizedBookings.filter(isTransportBooking).map((b) => {
        const locParts = (b.location || '').split('&').map((s) => s.trim());
        return {
          id: b.id || b._id,
          _id: b._id || b.id,
          requestType: 'booking',
          providerName: b.providerName || 'Josh Pets Hub Air & Road Pet Relocators',
          serviceType: b.serviceType || 'Transport',
          status: b.status || 'Confirmed',
          departureCity: b.departureCity || locParts[0] || 'Pickup Hub',
          destinationCity: b.destinationCity || locParts[1] || locParts[0] || 'Drop Destination',
          location: b.location || `${b.departureCity || 'City'} ➔ ${b.destinationCity || 'City'}`,
          expectedDate: b.date || b.bookingDate || 'Scheduled Date',
          bookingDate: b.date || b.bookingDate,
          timeSlot: b.timeSlot,
          petName: b.petName || b.petDetails?.name || 'Pet',
          petSpecies: b.petSpecies || b.petDetails?.species || 'Dog',
          petBreed: b.petBreed || b.petDetails?.breed || 'Domestic Companion',
          quoteAmount: b.fee || 0,
          fee: b.fee || 0,
          paymentStatus: b.paymentStatus || 'Paid',
          relocationType: b.relocationType || 'Pet Relocation & Transport',
          providerReply: b.providerReply || `Booking confirmed! Assigned coordinator (${b.leadCoordinator || 'Logistics Lead'}) will coordinate pre-transit pickup for your pet.`,
          createdAt: b.createdAt || new Date().toISOString()
        };
      });

      if (transportBookings.length > 0) {
        setUserTransportEnquiries((prev) => {
          const seen = new Set();
          const merged = [];
          for (const item of [...transportBookings, ...prev]) {
            const key = item.id || item._id;
            if (!seen.has(key)) {
              seen.add(key);
              merged.push(item);
            }
          }
          return merged;
        });
      }
    } catch (err) {
      console.error(err);
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleCreateRelocationRequest = (e) => {
    e.preventDefault();
    const cleanPhone = (relocContactPhone || user?.mobile || user?.phone || '').replace(/\D/g, '');
    if (!cleanPhone || cleanPhone.length !== 10) {
      toast.error('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (!relocPetName.trim() || !relocPetBreed.trim()) {
      toast.error('Please specify your pet name and breed.');
      return;
    }
    if (!relocDepCity.trim() || !relocDestCity.trim()) {
      toast.error('Please enter pickup and destination cities.');
      return;
    }

    setIsSubmittingRelocation(true);
    try {
      const uEmail = (user?.email || '').trim().toLowerCase();
      const finalUserId = user?._id || user?.id || (uEmail ? `usr-${uEmail}` : 'usr-custom');
      saveTransportEnquiry({
        providerId: 'TRP-101',
        providerName: 'Josh Pets Hub Air & Road Pet Relocators (Central Hub)',
        userId: finalUserId,
        userName: relocContactName.trim() || user?.name || 'Pet Parent',
        customerName: relocContactName.trim() || user?.name || 'Pet Parent',
        userEmail: uEmail,
        customerEmail: uEmail,
        ownerEmail: uEmail,
        email: uEmail,
        userPhone: cleanPhone,
        customerPhone: cleanPhone,
        ownerPhone: cleanPhone,
        mobile: cleanPhone,
        phone: cleanPhone,
        relocationType: relocType,
        departureCity: relocDepCity.trim(),
        destinationCity: relocDestCity.trim(),
        expectedDate: relocDate || 'Flexible / Next 15 Days',
        preferredModes: [relocMode],
        petSpecies: relocPetSpecies,
        petName: relocPetName.trim(),
        petBreed: relocPetBreed.trim(),
        petAge: relocPetAge.trim() || 'Adult',
        petWeight: relocPetWeight.trim() || '12 kg',
        vaccinationStatus: 'Fully Vaccinated',
        travelFriendly: 'Yes, Travel Friendly',
        note: relocNote.trim(),
        requestType: 'enquiry',
        status: 'Under Review',
        coordinatorPhone: '+91 98765 43210'
      });

      toast.success('🎉 Your pet relocation request has been submitted successfully!');
      setShowNewRelocationModal(false);
      setRelocPetName('');
      setRelocPetBreed('');
      setRelocPetAge('');
      setRelocPetWeight('');
      setRelocDepCity('');
      setRelocDestCity('');
      setRelocDate('');
      setRelocNote('');
      loadTransportData();
    } catch (err) {
      toast.error('Could not submit relocation request. Please try again.');
    } finally {
      setIsSubmittingRelocation(false);
    }
  };

  const loadAdoptionData = () => {
    if (user) {
      const myApps = getUserAdoptionApplications(user);
      setUserAdoptionApps(myApps);

      const myPets = getGuardianListedPets(user);
      setGuardianPets(myPets);

      const receivedApps = getGuardianAdoptionApplications(user);
      setGuardianApps(receivedApps);
    }
  };

  const loadMatingData = () => {
    if (user) {
      try {
        const all = JSON.parse(localStorage.getItem('joshpetshub_mating_enquiries') || '[]');
        const uId = String(user.id || user._id || '').trim();
        const uEmail = (user.email || '').toLowerCase().trim();
        const myProposals = all.filter(p => {
          if (!p) return false;
          const pUserId = String(p.senderId || p.userId || p.user_id || '').trim();
          const pEmail = (p.senderEmail || p.ownerEmail || p.email || '').toLowerCase().trim();
          if (uEmail && pEmail && uEmail !== pEmail) return false;
          if (uId && uId !== 'usr-custom' && pUserId && pUserId !== 'usr-custom' && uId !== pUserId) return false;
          const isIdMatch = Boolean(uId && uId !== 'usr-custom' && pUserId && pUserId === uId);
          const isEmailMatch = Boolean(uEmail && pEmail && uEmail === pEmail);
          return isIdMatch || isEmailMatch;
        });
        setUserMatingProposals(myProposals);
      } catch (_) {
        setUserMatingProposals([]);
      }
    }
  };

  const handleUpdateApplicantStatus = (appId, newStatus) => {
    updateAdoptionApplicationStatus(appId, newStatus);
    loadAdoptionData();
    toast.success(`Application status updated to "${newStatus}"!`, {
      icon: '🐾'
    });
  };

  const handleUpdateProfile = async (e) => {
    e.preventDefault();

    setCurrentPasswordError('');

    const isPasswordChangeAttempted = Boolean(currentPassword || newPassword || confirmPassword);

    if (isPasswordChangeAttempted) {
      if (!currentPassword) {
        setCurrentPasswordError('Please enter your current password *');
        toast.error('Please enter your current password.', { icon: '🔒' });
        return;
      }

      // Check current password against explicitly known stored plain-text password if available
      const getKnownPassword = () => {
        if (user?.password && !user.password.startsWith('$2')) return user.password;
        try {
          const saved = JSON.parse(localStorage.getItem('joshpetshub_user') || 'null');
          if (saved?.password && !saved.password.startsWith('$2')) return saved.password;
          const reg = JSON.parse(localStorage.getItem('joshpetshub_registered_users') || '[]');
          const found = reg.find(u => (user?._id && u._id === user._id) || (user?.email && u.email && u.email.toLowerCase() === user.email.toLowerCase()) || (user?.mobile && u.mobile && u.mobile === user.mobile));
          if (found?.password && !found.password.startsWith('$2')) return found.password;
          if (found?.password_plain) return found.password_plain;
        } catch (e) {}

        const DEMO_PWDS = {
          'admin@joshpetshub.com': 'Admin@123',
          'superadmin@joshpetshub.com': 'SuperAdmin@123'
        };
        if (user?.email && DEMO_PWDS[user.email.toLowerCase()]) {
          return DEMO_PWDS[user.email.toLowerCase()];
        }
        return null;
      };

      const knownPassword = getKnownPassword();
      if (knownPassword && currentPassword !== knownPassword) {
        setCurrentPasswordError('Current password does not match what is in the database *');
        toast.error('Current password does not match what is in the database. Please try again.', { icon: '❌' });
        return;
      }

      if (!newPassword) {
        setNewPasswordError('Please enter your new password *');
        toast.error('Please enter your new password.', { icon: '🔑' });
        return;
      }
      if (newPassword === currentPassword) {
        setNewPasswordError('New password cannot be the same as your current password *');
        toast.error('New password cannot be the same as your current password.', { icon: '⚠️' });
        return;
      }
      if (newPassword.length < 8) {
        setNewPasswordError('New password must be at least 8 characters *');
        toast.error('New password must be at least 8 characters long.', { icon: '⚠️' });
        return;
      }
      if (newPassword.length > 32) {
        setNewPasswordError('New password total length must not exceed 32 characters *');
        toast.error('New password total length must not exceed 32 characters.', { icon: '⚠️' });
        return;
      }
      if (!/[A-Z]/.test(newPassword)) {
        setNewPasswordError('Must contain at least 1 capital letter (A-Z) *');
        toast.error('New password must contain at least 1 capital letter (A-Z).', { icon: '⚠️' });
        return;
      }
      if (!/[a-z]/.test(newPassword)) {
        setNewPasswordError('Must contain at least 1 small letter (a-z) *');
        toast.error('New password must contain at least 1 small letter (a-z).', { icon: '⚠️' });
        return;
      }
      if (!/[0-9]/.test(newPassword)) {
        setNewPasswordError('Must contain at least 1 number (0-9) *');
        toast.error('New password must contain at least 1 number (0-9).', { icon: '⚠️' });
        return;
      }
      if (!/[!@#$%^&*(),.?":{}|<>\-_+=[\]\\/~`]/.test(newPassword)) {
        setNewPasswordError('Must contain at least 1 special character (!@#$%^&*) *');
        toast.error('New password must contain at least 1 special character (!@#$%^&*).', { icon: '⚠️' });
        return;
      }
      if (!confirmPassword) {
        toast.error('Please re-enter your new password to confirm.', { icon: '🔑' });
        return;
      }
      if (newPassword !== confirmPassword) {
        toast.error('New passwords do not match. Please verify.', { icon: '❌' });
        return;
      }
    }

    setIsUpdatingProfile(true);
    const payload = {
      name: name.trim(),
      email: email.trim(),
      mobile: phone.trim(),
      phone: phone.trim(),
      avatar
    };

    if (isPasswordChangeAttempted) {
      payload.currentPassword = currentPassword;
      payload.newPassword = newPassword;
      payload.confirmPassword = confirmPassword;
    }

    const result = await dispatch(updateProfile(payload));
    setIsUpdatingProfile(false);

    if (updateProfile.fulfilled.match(result)) {
      if (isPasswordChangeAttempted) {
        toast.success('Profile and password updated successfully!');
      } else {
        toast.success('Profile details updated successfully!');
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setCurrentPasswordError('');
      setNewPasswordError('');
      setPassword('');
      setShowCurrentPassword(false);
      setShowNewPassword(false);
      setShowConfirmPassword(false);
    } else {
      const errMsg = result.payload || 'Profile update failed.';
      if (typeof errMsg === 'string' && errMsg.toLowerCase().includes('current password')) {
        setCurrentPasswordError('Current password does not match what is in the database *');
      }
      toast.error(errMsg, { icon: '❌' });
    }
  };

  const handleAddAddress = async (e) => {
    e.preventDefault();
    if (!addrName.trim() || !addrPhone.trim() || !addrStreet.trim() || !addrCity.trim() || !addrState.trim() || !addrZip.trim()) {
      toast.error('Please enter all address parameters.');
      return;
    }

    const cleanZip = addrZip.replace(/\D/g, '');
    if (cleanZip.length !== 6) {
      toast.error('Pincode must be exactly 6 numerical digits.');
      return;
    }

    const payload = {
      name: addrName.trim(),
      phone: addrPhone.trim(),
      streetAddress: addrStreet.trim(),
      city: addrCity.trim(),
      state: addrState.trim(),
      postalCode: addrZip.trim(),
      isDefault: !displayedAddresses || displayedAddresses.length === 0
    };

    const result = await dispatch(addUserAddress(payload));
    if (addUserAddress.fulfilled.match(result)) {
      toast.success('Address added to your book!');
      setShowAddressForm(false);
      // Clear address inputs
      setAddrName('');
      setAddrPhone('');
      setAddrStreet('');
      setAddrCity('');
      setAddrState('');
      setAddrZip('');
    } else {
      toast.error(result.payload || 'Could not save address.');
    }
  };

  const handleRemoveAddress = (addressId) => {
    dispatch(removeUserAddress(addressId));
    toast.success('Address removed.');
  };

  const handleLogoutClick = () => {
    setShowLogoutConfirm(true);
  };

  const handleConfirmLogout = () => {
    setShowLogoutConfirm(false);
    dispatch(logout());
    navigate('/', { replace: true });
    toast.success('Logged out successfully.');
  };

  // Helper for Status Badge styling
  const renderStatusBadge = (status) => {
    switch (status) {
      case 'Approved':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-200">
            <CircleCheck size={12} className="text-emerald-700" /> Approved & Ready
          </span>
        );
      case 'Contacted':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-[#f8efcd] text-[#0F2E23] border border-[#e6c968]">
            <Phone size={12} className="text-[#0F2E23]" /> Guardian Contacted
          </span>
        );
      case 'Under Review':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-amber-100 text-amber-800 border border-amber-200">
            <Clock size={12} className="text-amber-700" /> Under Review
          </span>
        );
      case 'Rejected':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-rose-100 text-rose-800 border border-rose-200">
            <ShieldAlert size={12} className="text-rose-700" /> Not Selected
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-blue-100 text-blue-800 border border-blue-200">
            <Clock size={12} className="text-blue-700" /> Application Submitted
          </span>
        );
    }
  };

  if (!isAuthenticated) {
    return null;
  }

  if (loading || !user) {
    return (
      <div className="max-w-7xl mx-auto px-4 md:px-8 py-10 lg:py-20 flex flex-col items-center justify-center space-y-4">
        <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-accent"></div>
        <p className="text-xs text-gray-500 font-bold uppercase tracking-wider">Loading user profile...</p>
      </div>
    );
  }

  // Strictly verify membership has completed payment, genuine transaction ID, and belongs to user
  const isValidPaidMembership = Boolean(
    membership &&
    membership.status === 'ACTIVE' &&
    (membership.paymentStatus === 'PAID' || membership.paymentStatus === 'Paid') &&
    Number(membership.totalPaid) > 0 &&
    membership.transactionId &&
    membership.transactionId !== 'TXN-ACTIVE' &&
    membership.transactionId !== 'TXN_PET_69033320' &&
    membership.transactionId !== 'UNPAID' &&
    membership.transactionId !== 'FREE' &&
    user?.email &&
    membership.userEmail &&
    membership.userEmail.trim().toLowerCase() === user.email.trim().toLowerCase()
  );

  const isVipMember = Boolean(
    isValidPaidMembership && (
      membership.tier === 'VIP' ||
      membership.tier?.toLowerCase()?.includes('vip') ||
      membership.packageTier?.toLowerCase()?.includes('vip') ||
      membership.packageName?.toLowerCase()?.includes('vip') ||
      membership.basePrice === 499 ||
      membership.amount === 589
    )
  );

  const isStandardMember = Boolean(
    isValidPaidMembership && !isVipMember
  );

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 py-10">
      
      {/* Overview Dashboard Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-beige pb-6 mb-8">
        <div>
          <h1 className="font-serif text-2xl md:text-3xl text-primary font-medium flex flex-wrap items-center gap-2.5">
            <span>Welcome Back, {user.name}</span>
            {isVipMember && (
              <span className="inline-flex items-center px-3 py-1 rounded-lg text-[10px] sm:text-[11px] font-black uppercase tracking-[0.16em] bg-[#0F2E23] text-[#D4AF37] border border-[#D4AF37]/60 shadow-sm ring-1 ring-[#D4AF37]/25">
                VIP PASSHOLDER
              </span>
            )}
            {isStandardMember && (
              <span className="inline-flex items-center px-3 py-1 rounded-lg text-[10px] sm:text-[11px] font-black uppercase tracking-[0.16em] bg-[#0F2E23] text-emerald-300 border border-emerald-400/50 shadow-sm ring-1 ring-emerald-400/25">
                STANDARD PASSHOLDER
              </span>
            )}
          </h1>
          <p className="text-xs text-gray-400 font-medium mt-1">
            Logged in as <strong className="text-gray-600">{user.email}</strong>
            {user.mobile && <span> • Mobile: <strong className="text-gray-600">{user.mobileCountryCode || '+91'} {user.mobile}</strong></span>}
            {user.whatsapp && <span> • WhatsApp: <strong className="text-emerald-700">{user.whatsappCountryCode || '+91'} {user.whatsapp}</strong></span>}
            {user.purpose && <span> • Purpose: <strong className="text-primary font-bold">✨ {user.purpose}</strong></span>}
            {user.location && <span> • Location: <strong className="text-gray-600">{user.location}</strong></span>}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        
        {/* Navigation Sidebar (Left 3 Columns) */}
        <aside className="lg:col-span-3 bg-white border border-beige p-6 space-y-2 shadow-sm rounded-xl">
          {[
            { id: 'profile', label: 'Profile Details', icon: <User size={16} /> },
            { id: 'bookings', label: 'Service Bookings', icon: <Calendar size={16} /> },
            { id: 'orders', label: 'Order History', icon: <ShoppingBag size={16} /> },
            { 
              id: 'transport-enquiries', 
              label: `Pet Relocation (${userTransportEnquiries.length})`, 
              icon: <Truck size={16} /> 
            },
            { 
              id: 'my-applications', 
              label: `My Adoption Enquiries (${userAdoptionApps.length})`, 
              icon: <Heart size={16} /> 
            },
            { 
              id: 'mating-proposals', 
              label: `Mating Proposals (${userMatingProposals.length})`, 
              icon: <HeartHandshake size={16} /> 
            },
            { 
              id: 'adoption-listings', 
              label: `My Listed Pets (${guardianPets.length})`, 
              icon: <ShieldCheck size={16} /> 
            },
            { id: 'prescriptions', label: 'Prescriptions', icon: <ClipboardList size={16} /> },
            { id: 'addresses', label: 'Address Book', icon: <MapPin size={16} /> },
            { id: 'profile_settings', label: 'Profile & Settings', icon: <Settings size={16} /> }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => handleTabChange(tab.id)}
              className={`w-full flex items-center gap-3 px-4 py-3.5 text-xs font-bold tracking-wider uppercase transition rounded-xl text-left cursor-pointer group ${
                activeTab === tab.id 
                  ? 'bg-[#0F2E23] text-[#d4af37] shadow-md border border-[#163f30]' 
                  : 'text-gray-500 hover:bg-[#f8efcd]/40 hover:text-[#0F2E23] border border-transparent'
              }`}
            >
              <div className={`p-1.5 rounded-lg transition-colors ${activeTab === tab.id ? 'bg-[#163f30] text-[#d4af37]' : 'bg-gray-100 text-gray-400 group-hover:bg-[#d4af37]/20 group-hover:text-[#0F2E23]'}`}>
                {tab.icon}
              </div>
              <span className="truncate">{tab.label}</span>
            </button>
          ))}

          {/* Sidebar Logout Button */}
          <div className="pt-2 border-t border-gray-100 mt-2">
            <button
              type="button"
              onClick={handleLogoutClick}
              className="w-full flex items-center gap-3 px-4 py-3 text-xs font-bold tracking-wider uppercase transition rounded-xl text-left cursor-pointer group bg-rose-50/70 hover:bg-rose-100 text-rose-600 border border-rose-200/80 active:scale-95"
            >
              <div className="p-1.5 rounded-lg bg-rose-100 text-rose-600 group-hover:bg-rose-200 transition-colors">
                <LogOut size={16} />
              </div>
              <span>Log Out</span>
            </button>
          </div>
        </aside>

        {/* Dynamic Display Panel (Right 9 Columns) */}
        <div ref={contentPanelRef} id="dashboard-content-panel" className="lg:col-span-9 bg-white border border-beige p-4 sm:p-6 md:p-8 shadow-sm rounded-xl">
          
          {/* =========================================================================
              TAB: SERVICE BOOKINGS
             ========================================================================= */}
          {activeTab === 'bookings' && (
            <div id="section-bookings" className="space-y-6 scroll-mt-24">
              <h2 className="font-serif text-lg font-bold text-primary border-b border-beige pb-2">
                Service Bookings
              </h2>
              
              {historyLoading ? (
                <p className="text-xs text-gray-400">Loading bookings...</p>
              ) : bookings.length > 0 ? (
                <div className="space-y-4">
                  {bookings.map((booking) => (
                    <div key={booking._id || booking.id} className="border border-beige p-4 sm:p-5 text-xs space-y-4 rounded-xl">
                      <div className="grid grid-cols-2 sm:flex sm:flex-wrap justify-between items-center bg-secondary p-3 border-b border-beige gap-2.5 rounded-lg">
                        <div>
                          <p className="text-gray-400 font-medium">BOOKING ID</p>
                          <p className="font-bold text-primary">{booking._id || booking.id}</p>
                        </div>
                        <div>
                          <p className="text-gray-400 font-medium">SERVICE</p>
                          <p className="font-semibold text-primary">{booking.serviceType}</p>
                        </div>
                        <div>
                          <p className="text-gray-400 font-medium">DATE & TIME</p>
                          <p className="font-semibold text-primary">
                            {(() => {
                              const d = new Date(booking.date);
                              if (!isNaN(d.getTime())) {
                                return d.toLocaleDateString('en-GB');
                              }
                              return booking.date || 'Scheduled Date';
                            })()} at {booking.timeSlot}
                          </p>
                        </div>
                        <div>
                          <p className="text-gray-400 font-medium">STATUS</p>
                          <span className={`font-bold uppercase ${
                            booking.status === 'Completed' ? 'text-green-600' :
                            booking.status === 'Cancelled' ? 'text-red-500' : 'text-accent'
                          }`}>{booking.status}</span>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 pt-1">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 bg-[#f8efcd] text-[#0F2E23] rounded-full flex items-center justify-center border border-[#e6c968] shrink-0">
                            <Calendar size={18} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-primary truncate text-xs sm:text-sm">{booking.providerName}</p>
                            <p className="text-[10px] text-gray-400 truncate">Location: {booking.location}</p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-3 pt-2.5 sm:pt-0 border-t border-slate-100 sm:border-0 shrink-0">
                          <div className="text-left sm:text-right">
                            <span className="font-bold text-primary block text-xs sm:text-sm">₹{booking.fee}</span>
                            <span className={`text-[10px] uppercase font-bold block ${booking.paymentStatus === 'Paid' ? 'text-green-600' : 'text-amber-500'}`}>
                              {booking.paymentStatus}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDownloadBookingBill(booking)}
                            className="px-3 py-1.5 bg-[#0F2E23] hover:bg-[#163f30] text-[#D4AF37] hover:text-white rounded-lg text-[10.5px] font-bold shadow-xs transition inline-flex items-center gap-1.5 cursor-pointer active:scale-95 shrink-0 whitespace-nowrap"
                            title="Download official bill in PDF format"
                          >
                            <Download size={11} />
                            <span>Download Bill (PDF)</span>
                          </button>
                        </div>
                      </div>

                      {/* Pet & Appointment Details Preview */}
                      {(booking.petName || booking.petDetails?.name || booking.bookingMode) && (
                        <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
                          {(booking.petName || booking.petDetails?.name) && (
                            <span className="font-bold text-[#0F2E23]">
                              Pet: {booking.petName || booking.petDetails?.name} {booking.petBreed || booking.petDetails?.breed ? `(${booking.petBreed || booking.petDetails?.breed})` : ''}
                            </span>
                          )}
                          {booking.bookingMode && (
                            <span className="bg-emerald-50 text-emerald-800 border border-emerald-100 px-2 py-0.5 rounded text-[10px] font-bold">
                              {booking.bookingMode}
                            </span>
                          )}
                          {(booking.petSymptoms || booking.specialNotes) && (
                            <span className="text-slate-500 truncate max-w-sm">
                              Note: {booking.petSymptoms || booking.specialNotes}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-4 lg:p-10 border border-dashed border-[#d4af37]/40 rounded-2xl text-center space-y-3 bg-[#fdfaf2] shadow-sm">
                  <div className="w-14 h-14 bg-[#f8efcd] text-[#0F2E23] rounded-full flex items-center justify-center mx-auto border border-[#e6c968]">
                    <Calendar size={24} />
                  </div>
                  <h3 className="font-serif text-lg font-bold text-[#0F2E23]">No Bookings Yet</h3>
                  <p className="text-xs text-gray-500 max-w-md mx-auto leading-relaxed">
                    You haven't scheduled any premium services yet. Treat your pet to grooming, walking, or veterinary care!
                  </p>
                  <div className="pt-3">
                    <Link
                      to="/services"
                      className="px-5 py-2.5 bg-[#0F2E23] text-[#d4af37] hover:text-white hover:bg-[#163f30] rounded-xl text-xs font-bold shadow transition inline-flex items-center gap-1.5"
                    >
                      <Sparkles size={14} />
                      <span>Explore Services</span>
                    </Link>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* =========================================================================
              TAB 1: ORDER HISTORY
             ========================================================================= */}
          {activeTab === 'orders' && (
            <div id="section-orders" className="space-y-6 scroll-mt-24">
              <h2 className="font-serif text-lg font-bold text-primary border-b border-beige pb-2">
                Order History
              </h2>
              
              {historyLoading ? (
                <p className="text-xs text-gray-400">Loading orders...</p>
              ) : orders.length > 0 ? (
                <div className="space-y-4">
                  {orders.map((order) => {
                    const orderId = order._id || order.id || 'ORD-UNKNOWN';
                    const orderDate = new Date(order.createdAt || order.created_at || Date.now()).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric'
                    });
                    const orderItemsList = order.orderItems || order.order_items || [];
                    const tracking = order.trackingNumber || order.tracking_number || order.trackingCode || 'TRK-Active';
                    const totalAmt = order.pricing?.total ?? (order.total || order.total_amount || 0);

                    return (
                      <div key={orderId} className="border border-beige p-4 sm:p-5 text-xs space-y-4 rounded-xl bg-white shadow-2xs">
                        {/* Top metadata */}
                        <div className="grid grid-cols-2 sm:flex sm:flex-wrap justify-between items-center bg-secondary p-3 border-b border-beige gap-2.5 rounded-lg">
                          <div>
                            <p className="text-gray-400 font-medium">ORDER ID</p>
                            <p className="font-bold text-primary font-mono">{orderId}</p>
                          </div>
                          <div>
                            <p className="text-gray-400 font-medium">DATE PLACED</p>
                            <p className="font-semibold text-primary">{orderDate}</p>
                          </div>
                          <div>
                            <p className="text-gray-400 font-medium">EXPECTED DELIVERY</p>
                            <p className="font-semibold text-emerald-700">
                              {new Date(
                                order.expectedDeliveryDate ||
                                order.expected_delivery_date ||
                                (new Date(order.createdAt || order.created_at || Date.now()).getTime() + 5 * 86400000)
                              ).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                            </p>
                          </div>
                          <div>
                            <p className="text-gray-400 font-medium">SHIPPING STATUS</p>
                            <span className={`font-bold uppercase ${
                              (order.shippingStatus || order.shipping_status) === 'Delivered' ? 'text-green-600' :
                              (order.shippingStatus || order.shipping_status) === 'Cancelled' ? 'text-red-500' : 'text-accent'
                            }`}>{order.shippingStatus || order.shipping_status || 'Processing'}</span>
                          </div>
                          <div>
                            <p className="text-gray-400 font-medium">TOTAL AMOUNT</p>
                            <p className="font-bold text-primary">₹{Number(totalAmt).toLocaleString('en-IN')}</p>
                          </div>
                        </div>

                        {/* Order Type Badge (e.g. Pet Purchase) */}
                        {order.orderType === 'PET_PURCHASE' && (
                          <div className="flex items-center gap-2">
                            <span className="px-2.5 py-0.5 bg-amber-100 text-amber-900 border border-amber-300 rounded-md text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shadow-2xs">
                              🐾 Certified Pet Purchase
                            </span>
                            <span className="text-[11px] text-slate-500 font-medium">
                              Escrow Verified • Direct Breeder / Seller Listing
                            </span>
                          </div>
                        )}

                        {/* Items Row */}
                        <div className="space-y-3 divide-y divide-slate-100">
                          {orderItemsList.map((item, idx) => {
                            const itPrice = Number(item.price) || 0;
                            const itQty = item.quantity || 1;
                            return (
                              <div key={idx} className="flex items-start sm:items-center justify-between gap-3 pt-3 first:pt-0">
                                <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                                  <img 
                                    src={item.image || 'https://images.unsplash.com/photo-1548199973-03cce0bbc87b?q=80&w=800'} 
                                    alt={item.name} 
                                    className="w-12 h-12 sm:w-14 sm:h-14 object-cover bg-gray-100 border border-beige rounded-lg shadow-2xs shrink-0 mt-0.5 sm:mt-0" 
                                    onError={(e) => {
                                      e.currentTarget.onerror = null;
                                      e.currentTarget.src = 'https://images.unsplash.com/photo-1548199973-03cce0bbc87b?q=80&w=800';
                                    }}
                                  />
                                  <div className="min-w-0 flex-1">
                                    <p 
                                      className="font-bold text-primary text-xs sm:text-sm leading-snug break-words line-clamp-2"
                                      title={item.name}
                                    >
                                      {item.name}
                                    </p>
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] text-gray-500 mt-1">
                                      <span>Qty: <strong className="text-primary font-semibold">{itQty}</strong></span>
                                      <span>•</span>
                                      <span>Price: ₹{itPrice.toLocaleString('en-IN')}</span>
                                      {item.breed && (
                                        <>
                                          <span>•</span>
                                          <span className="truncate">Breed: {item.breed}</span>
                                        </>
                                      )}
                                      {item.sellerName && (
                                        <>
                                          <span>•</span>
                                          <span className="truncate">Seller: {item.sellerName}</span>
                                        </>
                                      )}
                                    </div>
                                  </div>
                                </div>
                                <div className="text-right shrink-0 pt-0.5 sm:pt-0">
                                  <span className="font-bold text-primary text-xs sm:text-sm whitespace-nowrap block">
                                    ₹{(itPrice * itQty).toLocaleString('en-IN')}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Actions */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-end border-t border-beige pt-3 text-[11px] gap-2.5">
                          <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto shrink-0">
                            {order.prescriptionId && (
                              <span className="px-2 py-0.5 bg-red-50 border border-red-200 text-red-700 font-semibold uppercase text-[9px] rounded shrink-0">
                                Prescription order under review
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDownloadOrderBill(order)}
                              className="px-3 py-1.5 bg-[#0F2E23] hover:bg-[#163f30] text-[#D4AF37] hover:text-white rounded-lg text-[10.5px] font-bold shadow-xs transition inline-flex items-center gap-1.5 cursor-pointer active:scale-95 shrink-0 whitespace-nowrap"
                            >
                              <Download size={11} />
                              <span>Download Bill</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-4 lg:p-10 border border-dashed border-[#d4af37]/40 rounded-2xl text-center space-y-3 bg-[#fdfaf2] shadow-sm">
                  <div className="w-14 h-14 bg-[#f8efcd] text-[#0F2E23] rounded-full flex items-center justify-center mx-auto border border-[#e6c968]">
                    <ShoppingBag size={24} />
                  </div>
                  <h3 className="font-serif text-lg font-bold text-[#0F2E23]">No Orders Placed Yet</h3>
                  <p className="text-xs text-gray-500 max-w-md mx-auto leading-relaxed">
                    You haven't made any purchases yet. Explore our premium selection of pet food, accessories, and grooming products!
                  </p>
                  <div className="pt-3">
                    <Link
                      to="/shop"
                      className="px-5 py-2.5 bg-[#0F2E23] text-[#d4af37] hover:text-white hover:bg-[#163f30] rounded-xl text-xs font-bold shadow transition inline-flex items-center gap-1.5"
                    >
                      <Sparkles size={14} />
                      <span>Explore Shop</span>
                    </Link>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* =========================================================================
              TAB 2: MY ADOPTION ENQUIRIES & APPLICATION STATUS
             ========================================================================= */}
          {activeTab === 'my-applications' && (
            <div id="section-my-applications" className="space-y-6 scroll-mt-24">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center border-b border-beige pb-3 gap-2">
                <div>
                  <h2 className="font-serif text-lg font-bold text-primary">
                    My Adoption Enquiries ({userAdoptionApps.length})
                  </h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Track the real-time application and screening status of pets you've applied to adopt.
                  </p>
                </div>
                <Link
                  to="/adopt"
                  className="px-3.5 py-2 bg-[#0F2E23] hover:bg-[#163f30] text-[#d4af37] hover:text-white rounded-lg text-xs font-bold transition flex items-center gap-1.5 shadow-sm"
                >
                  <Sparkles size={13} />
                  <span>Browse More Pets</span>
                </Link>
              </div>

              {userAdoptionApps.length > 0 ? (
                <div className="space-y-5">
                  {userAdoptionApps.map((app) => (
                    <div
                      key={app.id}
                      className="border border-[#e6c968]/50 rounded-2xl p-5 bg-white shadow-xs space-y-4 hover:border-[#d4af37] transition"
                    >
                      {/* Top Header Row */}
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 bg-[#f8efcd] text-[#0F2E23] rounded-full flex items-center justify-center border border-[#e6c968] shrink-0">
                            <Heart size={14} />
                          </div>
                          <span className="font-mono text-xs font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md">
                            {app.id}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            Applied on: {new Date(app.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>

                        <div>
                          {renderStatusBadge(app.status)}
                        </div>
                      </div>

                      {/* Main Application Details Row */}
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                        {/* Pet Thumbnail & Basic Info */}
                        <div className="md:col-span-4 flex items-start gap-3">
                          <img
                            src={app.petImage || 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?q=80&w=800&auto=format&fit=crop'}
                            alt={app.petName}
                            className="w-16 h-16 rounded-xl object-cover border border-[#e6c968]/60 shrink-0 bg-[#fdfaf2]"
                          />
                          <div className="min-w-0">
                            <h3 className="font-serif font-bold text-slate-900 text-sm truncate">
                              {app.petName}
                            </h3>
                            <p className="text-xs text-slate-500 truncate">{app.petBreed}</p>
                            <p className="text-[11px] text-[#0F2E23] font-semibold mt-0.5">{app.petCity}</p>
                            <Link
                              to={`/adopt/${app.petId}`}
                              className="text-[11px] text-[#0F2E23] hover:text-[#d4af37] font-bold hover:underline inline-flex items-center gap-0.5 mt-1"
                            >
                              <span>View Pet Listing</span>
                              <ArrowRight size={11} />
                            </Link>
                          </div>
                        </div>

                        {/* Guardian Contact Info */}
                        <div className="md:col-span-4 bg-slate-50/80 p-3 rounded-xl border border-slate-200/80 text-xs space-y-1">
                          <span className="text-[10px] uppercase font-bold text-slate-400 block">Pet Guardian</span>
                          <p className="font-bold text-slate-800">{app.guardianName || 'Verified Guardian'}</p>
                          <p className="text-[11px] text-slate-500 flex items-center gap-1">
                            <Phone size={11} className="text-slate-400" />
                            <span>{app.guardianPhone || 'Contact details via Chat'}</span>
                          </p>

                          {app.guardianPhone && (
                            <div className="pt-2 flex items-center gap-2">
                              <a
                                href={`https://wa.me/${app.guardianPhone.replace(/\D/g, '')}?text=${encodeURIComponent(`Hello ${app.guardianName || 'Guardian'}, I am following up on my adoption application for "${app.petName}" (Ref: ${app.id}) on JOSH PETS HUB.`)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="py-1 px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-[10px] inline-flex items-center gap-1 transition shadow-xs"
                              >
                                <MessageSquare size={11} />
                                <span>WhatsApp</span>
                              </a>
                              <a
                                href={`tel:${app.guardianPhone}`}
                                className="py-1 px-2.5 bg-[#0F2E23] hover:bg-[#163f30] text-[#d4af37] hover:text-white rounded-lg font-bold text-[10px] inline-flex items-center gap-1 transition shadow-xs"
                              >
                                <Phone size={11} />
                                <span>Call</span>
                              </a>
                            </div>
                          )}
                        </div>

                        {/* Your Application Summary */}
                        <div className="md:col-span-4 bg-[#fdfaf2] p-3 rounded-xl border border-[#e6c968]/50 text-xs space-y-1.5">
                          <span className="text-[10px] uppercase font-bold text-[#0F2E23] block">Your Submission</span>
                          <p className="text-slate-600">
                            <strong className="text-slate-800">Home:</strong> {app.homeType || 'Apartment'} • <strong className="text-slate-800">Exp:</strong> {app.hasPetExperience || 'Yes'}
                          </p>
                          <p className="text-[11px] text-slate-600 italic bg-white p-2 rounded-lg border border-[#e6c968]/30 line-clamp-3">
                            "{app.adoptionReason}"
                          </p>
                        </div>
                      </div>

                      {/* Status Advice Box */}
                      <div className="bg-slate-50 p-3 rounded-xl text-xs text-slate-600 flex items-center justify-between">
                        <span className="text-[11px]">
                          {app.status === 'Approved'
                            ? '🎉 Great news! Your application is approved. Coordinate with the guardian to bring your new pet home!'
                            : app.status === 'Contacted'
                            ? '📞 The guardian has initiated contact. Check your WhatsApp/phone calls for updates.'
                            : app.status === 'Under Review'
                            ? '⏳ The guardian is reviewing applications. You will be notified once shortlisted.'
                            : '🐾 Your application is in the queue. The guardian will reach out within 24–48 hours.'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-4 lg:p-10 border border-dashed border-[#d4af37]/40 rounded-2xl text-center space-y-3 bg-[#fdfaf2] shadow-sm">
                  <div className="w-14 h-14 bg-[#f8efcd] text-[#0F2E23] rounded-full flex items-center justify-center mx-auto border border-[#e6c968]">
                    <Heart size={24} />
                  </div>
                  <h3 className="font-serif text-lg font-bold text-[#0F2E23]">No Adoption Applications Yet</h3>
                  <p className="text-xs text-gray-500 max-w-md mx-auto leading-relaxed">
                    You have not applied for any pet adoptions yet. Find your perfect companion from our loving rescue pets!
                  </p>
                  <div className="pt-3">
                    <Link
                      to="/adopt"
                      className="px-5 py-2.5 bg-[#0F2E23] text-[#d4af37] hover:text-white hover:bg-[#163f30] rounded-xl text-xs font-bold shadow transition inline-flex items-center gap-1.5"
                    >
                      <Sparkles size={14} />
                      <span>Explore Free Adoption Pets</span>
                    </Link>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* =========================================================================
              TAB: MY MATING PROPOSALS & STUD INQUIRIES
             ========================================================================= */}
          {activeTab === 'mating-proposals' && (
            <div id="section-mating-proposals" className="space-y-6 scroll-mt-24">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center border-b border-beige pb-3 gap-2">
                <div>
                  <h2 className="font-serif text-lg font-bold text-primary">
                    My Mating Proposals ({userMatingProposals.length})
                  </h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Track all breeding proposals and mating requests you have submitted to certified studs and pet guardians.
                  </p>
                </div>
                <Link
                  to="/breeding"
                  className="px-4 py-2 bg-[#0F2E23] text-[#d4af37] hover:text-white hover:bg-[#163f30] rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-sm"
                >
                  <Sparkles size={14} />
                  <span>Browse Breeding Studs</span>
                </Link>
              </div>

              {userMatingProposals.length > 0 ? (
                <div className="space-y-4">
                  {userMatingProposals.map((prop) => (
                    <div
                      key={prop.id}
                      className="bg-[#fcfbf7] border border-[#e6dfcb] rounded-2xl p-5 hover:border-[#1D3B2E]/40 transition shadow-xs space-y-4"
                    >
                      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-md">
                              {prop.id}
                            </span>
                            <span className="text-xs text-gray-400">•</span>
                            <span className="text-xs font-bold text-slate-700">
                              Target Stud: <span className="text-[#1D3B2E] font-black">{prop.targetPetName}</span>
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 mt-1">
                            Guardian: <span className="font-semibold text-slate-700">{prop.targetParentName || 'Verified Guardian'}</span>
                            {prop.targetParentPhone && ` (${prop.targetParentPhone})`}
                          </p>
                        </div>

                        <span
                          className={`text-xs font-bold px-3 py-1 rounded-full border ${
                            prop.status === 'Accepted'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : prop.status === 'Declined'
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}
                        >
                          {prop.status === 'Accepted' ? 'Proposal Accepted 🎉' : prop.status === 'Declined' ? 'Declined' : 'Pending Review'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-white p-3.5 rounded-xl border border-slate-100 text-xs">
                        <div>
                          <span className="text-[10px] uppercase font-bold text-slate-400 block">Your Pet</span>
                          <span className="font-bold text-slate-800">{prop.petName || prop.senderPetName}</span>
                          <span className="text-slate-500 block text-[11px]">{prop.petBreed || prop.senderPetBreed}</span>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase font-bold text-slate-400 block">Your Contact</span>
                          <span className="font-bold text-slate-800">{prop.ownerName || prop.senderName}</span>
                          <span className="text-slate-500 block text-[11px]">{prop.ownerPhone || prop.senderPhone}</span>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase font-bold text-slate-400 block">Date Submitted</span>
                          <span className="font-bold text-slate-800">
                            {prop.createdAt ? new Date(prop.createdAt).toLocaleDateString() : 'Recent'}
                          </span>
                        </div>
                      </div>

                      {prop.message && (
                        <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 text-xs text-slate-600 italic">
                          "{prop.message}"
                        </div>
                      )}

                      {prop.targetParentPhone && (
                        <div className="flex justify-end pt-1">
                          <a
                            href={`https://wa.me/${prop.targetParentPhone.replace(/\D/g, '')}?text=${encodeURIComponent(
                              `Hello ${prop.targetParentName || 'Guardian'}, I am following up on my mating proposal for "${prop.targetPetName}" on Josh Pets Hub (Ref: ${prop.id}).`
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#25D366] hover:bg-[#1ebd5b] text-white text-xs font-bold rounded-lg transition shadow-xs"
                          >
                            <MessageSquare size={13} />
                            <span>Chat with Guardian on WhatsApp</span>
                          </a>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-4 lg:p-10 border border-dashed border-[#d4af37]/40 rounded-2xl text-center space-y-3 bg-[#fdfaf2] shadow-sm">
                  <div className="w-14 h-14 bg-[#f8efcd] text-[#0F2E23] rounded-full flex items-center justify-center mx-auto border border-[#e6c968]">
                    <HeartHandshake size={24} />
                  </div>
                  <h3 className="font-serif text-lg font-bold text-[#0F2E23]">No Mating Proposals Yet</h3>
                  <p className="text-xs text-gray-500 max-w-md mx-auto leading-relaxed">
                    You have not sent any mating proposals yet. Explore verified champion studs with KCI lineage, vet clearances, and health testing!
                  </p>
                  <div className="pt-3">
                    <Link
                      to="/breeding"
                      className="px-5 py-2.5 bg-[#0F2E23] text-[#d4af37] hover:text-white hover:bg-[#163f30] rounded-xl text-xs font-bold shadow transition inline-flex items-center gap-1.5"
                    >
                      <Sparkles size={14} />
                      <span>Browse Breeding Directory</span>
                    </Link>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* =========================================================================
              TAB 3: MY LISTED PETS & RECEIVED APPLICANTS TRACKING
             ========================================================================= */}
          {activeTab === 'adoption-listings' && (
            <div id="section-adoption-listings" className="space-y-6 scroll-mt-24">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center border-b border-beige pb-3 gap-2">
                <div>
                  <h2 className="font-serif text-lg font-bold text-primary">
                    My Listed Pets & Received Applications ({guardianPets.length})
                  </h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Track all adoption listings you created, manage applicant profiles, and update status in real-time.
                  </p>
                </div>
                <Link
                  to="/adopt"
                  className="px-3.5 py-2 bg-[#0F2E23] hover:bg-[#163f30] text-[#d4af37] hover:text-white rounded-lg text-xs font-bold transition flex items-center gap-1.5 shadow-sm"
                >
                  <Plus size={14} />
                  <span>List Pet For Free Adoption</span>
                </Link>
              </div>

              {/* Summary Stats Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 bg-[#fdfaf2] border border-[#e6c968]/60 rounded-xl text-center">
                  <span className="text-[10px] font-bold text-[#0F2E23] uppercase tracking-wider block">Pets Listed</span>
                  <span className="text-xl font-extrabold text-[#0F2E23]">{guardianPets.length}</span>
                </div>

                <div className="p-3 bg-blue-50/70 border border-blue-100 rounded-xl text-center">
                  <span className="text-[10px] font-bold text-blue-700 uppercase tracking-wider block">Total Applicants</span>
                  <span className="text-xl font-extrabold text-[#15559c]">{guardianApps.length}</span>
                </div>

                <div className="p-3 bg-amber-50/70 border border-amber-100 rounded-xl text-center">
                  <span className="text-[10px] font-bold text-amber-700 uppercase tracking-wider block">Under Review</span>
                  <span className="text-xl font-extrabold text-amber-700">
                    {guardianApps.filter((a) => a.status === 'Under Review' || a.status === 'Submitted').length}
                  </span>
                </div>

                <div className="p-3 bg-emerald-50/70 border border-emerald-100 rounded-xl text-center">
                  <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider block">Approved Adoptions</span>
                  <span className="text-xl font-extrabold text-emerald-700">
                    {guardianApps.filter((a) => a.status === 'Approved').length}
                  </span>
                </div>
              </div>

              {guardianPets.length > 0 ? (
                <div className="space-y-6">
                  {guardianPets.map((pet) => {
                    const petApplicants = guardianApps.filter((a) => String(a.petId) === String(pet.id));

                    return (
                      <div
                        key={pet.id}
                        className="border border-[#e6c968]/60 rounded-2xl p-5 bg-white shadow-sm space-y-5"
                      >
                        {/* Pet Info Header */}
                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
                          <div className="flex items-center gap-4">
                            <img
                              src={pet.image}
                              alt={pet.name}
                              className="w-16 h-16 rounded-2xl object-cover border border-[#e6c968]/50 shrink-0 bg-[#fdfaf2] shadow-xs"
                            />
                            <div>
                              <div className="flex items-center gap-2">
                                <h3 className="font-serif font-bold text-slate-900 text-base">
                                  {pet.name}
                                </h3>
                                <span className="text-[10px] font-bold bg-[#f8efcd] text-[#0F2E23] border border-[#e6c968] px-2 py-0.5 rounded-full">
                                  {pet.gender} • {pet.age}
                                </span>
                              </div>
                              <p className="text-xs text-slate-500">{pet.breed} • {pet.city}</p>
                              <Link
                                to={`/adopt/${pet.id}`}
                                className="text-[11px] text-[#0F2E23] hover:text-[#d4af37] font-bold hover:underline inline-flex items-center gap-1 mt-0.5"
                              >
                                <span>View Public Pet Profile</span>
                                <ExternalLink size={11} />
                              </Link>
                            </div>
                          </div>

                          <div className="text-right flex sm:flex-col items-center sm:items-end justify-between w-full sm:w-auto gap-1">
                            <span className="text-[10px] uppercase font-bold text-slate-400">Total Inquiries</span>
                            <span className="px-3 py-1 bg-[#fdfaf2] text-[#0F2E23] font-extrabold text-xs rounded-full border border-[#e6c968]">
                              👥 {petApplicants.length} Applicant{petApplicants.length !== 1 ? 's' : ''}
                            </span>
                          </div>
                        </div>

                        {/* Applicants Section */}
                        <div className="space-y-3">
                          <h4 className="font-serif text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                            <span>Applicants for {pet.name}</span>
                            <span className="text-[10px] font-normal text-slate-400">({petApplicants.length})</span>
                          </h4>

                          {petApplicants.length > 0 ? (
                            <div className="space-y-3">
                              {petApplicants.map((app) => (
                                <div
                                  key={app.id}
                                  className="border border-slate-200 rounded-xl p-4 bg-slate-50/60 space-y-3 hover:bg-white hover:border-[#d4af37] transition"
                                >
                                  {/* Applicant Header */}
                                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/60 pb-2">
                                    <div className="flex items-center gap-2">
                                      <div className="w-8 h-8 rounded-full bg-[#f8efcd] text-[#0F2E23] border border-[#e6c968] font-bold text-xs flex items-center justify-center">
                                        {app.applicantName ? app.applicantName.charAt(0) : 'U'}
                                      </div>
                                      <div>
                                        <p className="font-bold text-slate-900 text-xs">{app.applicantName}</p>
                                        <p className="text-[10px] text-slate-400">Ref: {app.id} • {new Date(app.createdAt).toLocaleDateString()}</p>
                                      </div>
                                    </div>

                                    {/* Action Status Selector */}
                                    <div className="flex items-center gap-2">
                                      <span className="text-[11px] text-slate-500 font-bold hidden sm:inline">Status:</span>
                                      <select
                                        value={app.status || 'Submitted'}
                                        onChange={(e) => handleUpdateApplicantStatus(app.id, e.target.value)}
                                        className="text-xs font-bold py-1.5 px-3 rounded-lg border border-slate-300 bg-white focus:outline-none focus:border-[#0F2E23] cursor-pointer shadow-2xs"
                                      >
                                        <option value="Submitted">Submitted (New)</option>
                                        <option value="Under Review">Under Review</option>
                                        <option value="Contacted">Contacted</option>
                                        <option value="Approved">Approved</option>
                                        <option value="Rejected">Rejected</option>
                                      </select>
                                    </div>
                                  </div>

                                  {/* Profile Details Grid */}
                                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs bg-white p-3 rounded-lg border border-slate-100">
                                    <div>
                                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Phone & WhatsApp</span>
                                      <p className="font-bold text-slate-800">{app.applicantPhone}</p>
                                    </div>

                                    <div>
                                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Email</span>
                                      <p className="font-semibold text-slate-700 truncate">{app.applicantEmail || 'Not provided'}</p>
                                    </div>

                                    <div>
                                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Living Environment</span>
                                      <p className="text-slate-700">
                                        <strong className="text-slate-900">{app.homeType || 'Apartment'}</strong> • Exp: {app.hasPetExperience || 'Yes'}
                                      </p>
                                    </div>

                                    <div className="sm:col-span-3 pt-1 border-t border-slate-100">
                                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Applicant's Note / Adoption Reason:</span>
                                      <p className="text-slate-700 italic mt-0.5 leading-relaxed bg-slate-50 p-2.5 rounded-md border border-slate-100">
                                        "{app.adoptionReason}"
                                      </p>
                                    </div>
                                  </div>

                                  {/* Contact Buttons */}
                                  <div className="flex items-center justify-end gap-2 pt-1">
                                    <a
                                      href={`https://wa.me/${(app.applicantPhone || '').replace(/\D/g, '')}?text=${encodeURIComponent(`Hello ${app.applicantName}! Regarding your adoption application for "${pet.name}" on JOSH PETS HUB, I would like to connect with you.`)}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="py-1.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-xs inline-flex items-center gap-1.5 transition shadow-xs cursor-pointer"
                                    >
                                      <MessageSquare size={13} />
                                      <span>WhatsApp Chat</span>
                                    </a>

                                    <a
                                      href={`tel:${app.applicantPhone}`}
                                      className="py-1.5 px-3 bg-[#0F2E23] hover:bg-[#163f30] text-[#d4af37] hover:text-white rounded-lg font-bold text-xs inline-flex items-center gap-1.5 transition shadow-xs cursor-pointer"
                                    >
                                      <Phone size={13} />
                                      <span>Call Applicant</span>
                                    </a>
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="p-4 bg-slate-50 rounded-xl text-center text-xs text-slate-400 font-medium">
                              No one has applied for {pet.name} yet. Share your listing to find loving pet parents!
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-4 lg:p-10 border border-dashed border-[#d4af37]/40 rounded-2xl text-center space-y-3 bg-[#fdfaf2] shadow-sm">
                  <div className="w-14 h-14 bg-[#f8efcd] text-[#0F2E23] rounded-full flex items-center justify-center mx-auto border border-[#e6c968]">
                    <ShieldCheck size={28} />
                  </div>
                  <h3 className="font-serif text-base font-bold text-slate-800">You Haven't Listed Any Pets For Adoption Yet</h3>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Are you fostering or rehoming a pet? List them for free adoption on JOSH PETS HUB to connect with verified adopters.
                  </p>
                  <div className="pt-2">
                    <Link
                      to="/adopt"
                      className="px-5 py-2.5 bg-[#0F2E23] text-[#d4af37] hover:text-white hover:bg-[#163f30] rounded-xl text-xs font-bold shadow transition inline-flex items-center gap-1.5"
                    >
                      <Plus size={14} />
                      <span>Post Pet For Free Adoption</span>
                    </Link>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* =========================================================================
              TAB 4: PRESCRIPTION HISTORY
             ========================================================================= */}
          {activeTab === 'prescriptions' && (
            <div id="section-prescriptions" className="space-y-6 scroll-mt-24">
              <h2 className="font-serif text-lg font-bold text-primary border-b border-beige pb-2">
                Prescription Uploads
              </h2>

              {historyLoading ? (
                <p className="text-xs text-gray-400">Loading prescriptions...</p>
              ) : prescriptions.length > 0 ? (
                <div className="space-y-4">
                  {prescriptions.map((presc) => (
                    <div key={presc._id} className="border border-beige p-5 text-xs grid grid-cols-1 md:grid-cols-4 gap-4 items-center rounded-xl">
                      <div className="md:col-span-2 space-y-1">
                        <p className="font-bold text-primary text-sm font-serif">Pet: {presc.patientName}</p>
                        <p className="text-gray-500">Doctor: {presc.veterinarianName} ({presc.clinicName || 'No Clinic'})</p>
                        <p className="text-[10px] text-gray-400">Date: {new Date(presc.createdAt).toLocaleDateString()}</p>
                      </div>

                      {/* Status */}
                      <div className="flex items-center gap-1.5">
                        {presc.status === 'Approved' ? (
                          <span className="text-green-600 font-bold uppercase flex items-center gap-1">
                            <CircleCheck size={16} /> Approved
                          </span>
                        ) : presc.status === 'Rejected' ? (
                          <span className="text-red-500 font-bold uppercase flex items-center gap-1">
                            <ShieldAlert size={16} /> Rejected
                          </span>
                        ) : (
                          <span className="text-accent font-bold uppercase flex items-center gap-1">
                            <Clock size={16} /> Under Review
                          </span>
                        )}
                      </div>

                      {/* File Link */}
                      <div className="text-right">
                        <a 
                          href={presc.prescriptionFileUrl.startsWith('/uploads') ? `http://localhost:5000${presc.prescriptionFileUrl}` : presc.prescriptionFileUrl} 
                          target="_blank" 
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 bg-primary text-white font-bold tracking-widest text-[10px] hover:bg-accent hover:text-primary transition uppercase inline-block text-center cursor-pointer rounded"
                        >
                          VIEW DOCUMENT
                        </a>
                      </div>
                      
                      {presc.reviewNotes && (
                        <div className="col-span-full bg-secondary p-3 border border-beige text-[11px] text-gray-600 rounded">
                          <strong>Pharmacist Notes:</strong> {presc.reviewNotes}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-4 lg:p-10 border border-dashed border-[#d4af37]/40 rounded-2xl text-center space-y-3 bg-[#fdfaf2] shadow-sm">
                  <div className="w-14 h-14 bg-[#f8efcd] text-[#0F2E23] rounded-full flex items-center justify-center mx-auto border border-[#e6c968]">
                    <ClipboardList size={24} />
                  </div>
                  <h3 className="font-serif text-lg font-bold text-gray-800">No Prescriptions Uploaded</h3>
                  <p className="text-xs text-gray-500 max-w-md mx-auto leading-relaxed">
                    You haven't uploaded any veterinary prescriptions yet. Securely upload them at the pharmacy to purchase medicines.
                  </p>
                  <div className="pt-3">
                    <Link
                      to="/pharmacy"
                      className="px-5 py-2.5 bg-[#0F2E23] text-[#d4af37] hover:text-white hover:bg-[#163f30] rounded-xl text-xs font-bold shadow transition inline-flex items-center gap-1.5"
                    >
                      <Plus size={14} />
                      <span>Visit Pharmacy</span>
                    </Link>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* =========================================================================
              TAB 5: ADDRESS BOOK
             ========================================================================= */}
          {activeTab === 'addresses' && (
            <div id="section-addresses" className="space-y-6 scroll-mt-24">
              <div className="flex justify-between items-center border-b border-beige pb-3">
                <h2 className="font-serif text-lg font-bold text-primary">
                  Shipping Addresses
                </h2>
                {((displayedAddresses && displayedAddresses.length > 0) || showAddressForm) && (
                  <button
                    onClick={() => setShowAddressForm(!showAddressForm)}
                    className="px-3.5 py-2 bg-[#0F2E23] hover:bg-[#163f30] text-[#d4af37] hover:text-white rounded-lg text-xs font-bold transition flex items-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <Plus size={14} /> <span>{showAddressForm ? 'Close Form' : 'Add New Address'}</span>
                  </button>
                )}
              </div>

              {/* Address Addition Form */}
              {showAddressForm && (
                <form onSubmit={handleAddAddress} className="border border-[#e6c968]/60 p-5 space-y-4 bg-[#fdfaf2] rounded-2xl shadow-xs">
                  <h3 className="font-serif text-sm font-bold text-[#0F2E23]">New Shipping Address</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <input
                      type="text"
                      placeholder="Receiver Name"
                      value={addrName}
                      onChange={(e) => setAddrName(e.target.value)}
                      className="px-3 py-2 border border-beige text-xs bg-white focus:outline-none focus:border-primary rounded-lg"
                      required
                    />
                    <input
                      type="tel"
                      placeholder="Phone Number (10 Digits)"
                      maxLength={10}
                      value={addrPhone}
                      onChange={(e) => setAddrPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      className="px-3 py-2 border border-beige text-xs bg-white focus:outline-none focus:border-primary rounded-lg"
                      required
                    />
                  </div>
                  <input
                    type="text"
                    placeholder="Street Address"
                    value={addrStreet}
                    onChange={(e) => setAddrStreet(e.target.value)}
                    className="w-full px-3 py-2 border border-beige text-xs bg-white focus:outline-none focus:border-primary rounded-lg"
                    required
                  />
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <input
                      type="text"
                      placeholder="City"
                      value={addrCity}
                      onChange={(e) => setAddrCity(e.target.value)}
                      className="px-3 py-2 border border-beige text-xs bg-white focus:outline-none focus:border-primary rounded-lg"
                      required
                    />
                    <input
                      type="text"
                      placeholder="State"
                      value={addrState}
                      onChange={(e) => setAddrState(e.target.value)}
                      className="px-3 py-2 border border-beige text-xs bg-white focus:outline-none focus:border-primary rounded-lg"
                      required
                    />
                    <input
                      type="tel"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      placeholder="Pincode (6 Digits)"
                      maxLength={6}
                      value={addrZip}
                      onChange={(e) => setAddrZip(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      onKeyDown={(e) => {
                        if (
                          !/[0-9]/.test(e.key) &&
                          !['Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'Tab', 'Enter'].includes(e.key) &&
                          !e.ctrlKey && !e.metaKey
                        ) {
                          e.preventDefault();
                        }
                      }}
                      onPaste={(e) => {
                        e.preventDefault();
                        const pasteData = (e.clipboardData || window.clipboardData).getData('text') || '';
                        const clean = pasteData.replace(/\D/g, '').slice(0, 6);
                        setAddrZip(clean);
                      }}
                      className="px-3 py-2 border border-beige text-xs bg-white focus:outline-none focus:border-primary rounded-lg"
                      required
                    />
                  </div>
                  <button type="submit" className="w-full py-2.5 bg-[#0F2E23] text-[#d4af37] hover:text-white hover:bg-[#163f30] font-bold text-xs rounded-xl transition shadow cursor-pointer">
                    SAVE ADDRESS
                  </button>
                </form>
              )}

              {/* Address list */}
              {displayedAddresses && displayedAddresses.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {displayedAddresses.map((a, idx) => {
                    const addrId = a._id || a.id || `addr-${idx}`;
                    return (
                      <div key={addrId} className="border border-[#e6c968]/50 p-5 text-xs flex justify-between items-start rounded-2xl bg-white shadow-xs hover:border-[#d4af37] transition">
                        <div className="flex items-start gap-3">
                          <div className="w-9 h-9 bg-[#f8efcd] text-[#0F2E23] rounded-full flex items-center justify-center border border-[#e6c968] shrink-0 mt-0.5">
                            <MapPin size={16} />
                          </div>
                          <div className="space-y-1">
                            <p className="font-bold text-primary flex items-center gap-2">
                              <span>{a.name}</span> 
                              {a.isDefault && <span className="bg-[#f8efcd] text-[#0F2E23] border border-[#e6c968] text-[9px] px-1.5 py-0.5 uppercase font-bold rounded">Default</span>}
                            </p>
                            <p className="text-gray-500">{a.streetAddress}</p>
                            <p className="text-gray-500">{a.city}, {a.state} - {a.postalCode}</p>
                            <p className="text-gray-400">Phone: {a.phone}</p>
                          </div>
                        </div>
                        <button
                          onClick={() => handleRemoveAddress(addrId)}
                          className="text-gray-400 hover:text-red-500 p-1 cursor-pointer transition"
                          title="Delete Address"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-4 lg:p-10 border border-dashed border-[#d4af37]/40 rounded-2xl text-center space-y-3 bg-[#fdfaf2] shadow-sm">
                  <div className="w-14 h-14 bg-[#f8efcd] text-[#0F2E23] rounded-full flex items-center justify-center mx-auto border border-[#e6c968]">
                    <MapPin size={24} />
                  </div>
                  <h3 className="font-serif text-lg font-bold text-[#0F2E23]">No Addresses Saved</h3>
                  <p className="text-xs text-gray-500 max-w-md mx-auto leading-relaxed">
                    You haven't added any shipping addresses yet. Add one now for a faster checkout experience on your next order.
                  </p>
                  <div className="pt-3">
                    <button
                      onClick={() => setShowAddressForm(true)}
                      className="px-5 py-2.5 bg-[#0F2E23] text-[#d4af37] hover:text-white hover:bg-[#163f30] rounded-xl text-xs font-bold shadow transition inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus size={14} />
                      <span>Add New Address</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* =========================================================================
              TAB 6: PROFILE DETAILS
             ========================================================================= */}
          {activeTab === 'profile_settings' && (
            <div id="section-profile_settings" className="scroll-mt-24">
              <ProfileSettingsView
                user={user}
                token={localStorage.getItem('joshpetshub_token')}
                onProfileUpdated={() => dispatch(fetchProfile())}
              />
            </div>
          )}

          {activeTab === 'profile' && (
            <div id="section-profile" className="space-y-6 scroll-mt-24">
              <h2 className="font-serif text-lg font-bold text-primary border-b border-beige pb-2">
                Profile Details
              </h2>

              {/* Active Service Pass / Membership Section in Profile (shown only when payment is verified) */}
              {isValidPaidMembership ? (
                <div className={`rounded-2xl p-4 sm:p-5 border text-white relative transition-all ${
                  isVipMember
                    ? 'bg-[#0F2E23] border-[#D4AF37]/90 shadow-[0_4px_18px_rgba(212,175,55,0.18)]'
                    : 'bg-[#0F2E23] border-[#D4AF37]/60 shadow-sm'
                }`}>
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#D4AF37]/25">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className={`text-[10px] sm:text-[10.5px] font-black uppercase tracking-wider px-3 py-1 rounded-full shadow-xs ${
                        isVipMember
                          ? 'bg-gradient-to-r from-[#D4AF37] via-[#E8CD69] to-[#B8860B] text-stone-950'
                          : 'bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40'
                      }`}>
                        {isVipMember ? 'VIP ELITE MEMBER' : 'STANDARD MEMBER'}
                      </span>
                      <span className="text-sm sm:text-base font-bold text-[#F3E5AB]">
                        {membership.packageName || (isVipMember ? 'VIP All-Access & Priority Pass' : 'Standard Service Pass')}
                      </span>
                    </div>

                    <div className="flex items-center gap-2.5 flex-wrap">
                      {/* Upgrade Subscription Button for Standard Members */}
                      {isStandardMember && (
                        <button
                          type="button"
                          onClick={() => window.dispatchEvent(new CustomEvent('open-service-access-modal', { detail: { serviceType: 'All Services', packageId: 'pass-vip-499', isUpgrade: true, forceOpen: true } }))}
                          title="Upgrade to VIP All-Access & Priority Pass"
                          className="px-3.5 py-1.5 bg-gradient-to-r from-amber-400 via-[#E5A922] to-amber-500 hover:brightness-110 text-stone-950 font-black rounded-xl text-xs shadow-md transition inline-flex items-center gap-1.5 cursor-pointer active:scale-95 animate-pulse"
                        >
                          <Sparkles size={13} className="text-stone-950" />
                          <span>Upgrade Subscription</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDownloadMembershipBill(membership)}
                        title="Download Payment Bill"
                        className="px-3.5 py-1.5 bg-[#D4AF37] hover:bg-[#E8CD69] text-stone-950 font-black rounded-xl text-xs shadow-md transition inline-flex items-center gap-1.5 cursor-pointer active:scale-95"
                      >
                        <Download size={13} />
                        <span>Download Bill</span>
                      </button>
                      <span className="text-[10.5px] font-bold text-[#E8CD69] bg-black/35 px-3 py-1.5 rounded-xl border border-[#D4AF37]/35 inline-flex items-center gap-2 shadow-xs">
                        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                        ACTIVE
                      </span>
                    </div>
                  </div>

                  {/* Clean, well-spaced metadata and perks */}
                  <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 pt-3 text-xs">
                    <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
                      <div className="inline-flex items-center gap-1.5">
                        <span className="text-[9.5px] uppercase font-bold text-[#D4AF37] tracking-wider">Ref:</span>
                        <span className="font-mono text-white text-xs font-bold">{membership.transactionId || 'TXN-ACTIVE'}</span>
                      </div>
                      <span className="text-white/25 hidden sm:inline">•</span>
                      <div className="inline-flex items-center gap-1.5">
                        <span className="text-[9.5px] uppercase font-bold text-[#D4AF37] tracking-wider">Validity:</span>
                        <span className="text-white text-xs font-semibold">1 Year Unlimited</span>
                      </div>
                      <span className="text-white/25 hidden sm:inline">•</span>
                      <div className="inline-flex items-center gap-1.5">
                        <span className="text-[9.5px] uppercase font-bold text-[#D4AF37] tracking-wider">Payment:</span>
                        <span className="text-white text-xs font-semibold">{membership.paymentMethod || 'UPI'}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-white/90 text-[11.5px] font-medium">
                      <span className="flex items-center gap-1.5"><span className="text-[#D4AF37] font-black text-xs">✓</span> Direct phone & chat</span>
                      <span className="flex items-center gap-1.5"><span className="text-[#D4AF37] font-black text-xs">✓</span> Verified background credentials</span>
                      <span className="flex items-center gap-1.5"><span className="text-[#D4AF37] font-black text-xs">✓</span> All services nationwide</span>
                    </div>
                  </div>

                  {/* ONLY SHOW UPGRADE BANNER FOR STANDARD MEMBERS */}
                  {isStandardMember && (
                    <div className="mt-3.5 pt-3 border-t border-[#D4AF37]/25 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-gradient-to-r from-amber-500/15 via-amber-400/5 to-transparent -mx-4 -mb-4 sm:-mx-5 sm:-mb-5 p-3.5 sm:px-5 rounded-b-2xl border-t border-amber-400/30">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-amber-400/20 text-amber-400 flex items-center justify-center shrink-0 border border-amber-400/40">
                          <Sparkles size={15} />
                        </div>
                        <div>
                          <span className="text-amber-300 font-bold text-xs block leading-tight">
                            Upgrade to VIP All-Access &amp; Priority Pass
                          </span>
                          <span className="text-white/75 text-[11px] leading-tight block mt-0.5">
                            Unlock 24/7 Priority Concierge, Express Bookings &amp; Senior Vet Consultations for ₹{vipPrice} + GST
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => window.dispatchEvent(new CustomEvent('open-service-access-modal', { detail: { serviceType: 'All Services', packageId: 'pass-vip-499', isUpgrade: true, forceOpen: true } }))}
                        className="px-4 py-2 bg-gradient-to-r from-[#D4AF37] via-[#E8CD69] to-[#B8860B] hover:brightness-110 text-stone-950 font-black rounded-xl text-xs uppercase tracking-wider transition cursor-pointer shadow-md flex items-center gap-1.5 shrink-0 active:scale-95"
                      >
                        <span>Upgrade Subscription</span>
                        <ArrowRight size={13} />
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                /* NO ACTIVE MEMBERSHIP CARD */
                <div className="rounded-xl border border-dashed border-beige bg-amber-50/40 p-3.5 sm:p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
                  <div>
                    <h3 className="font-bold text-primary font-serif text-sm flex items-center gap-1.5">
                      <Sparkles size={15} className="text-amber-500" />
                      <span>Service Access Membership</span>
                    </h3>
                    <p className="text-gray-500 text-xs mt-0.5">
                      No active pass. Choose Standard Pass (₹{stdPrice} + GST) or VIP Pass (₹{vipPrice} + GST) to unlock direct provider access.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => window.dispatchEvent(new CustomEvent('open-service-access-modal', { detail: { serviceType: 'Grooming' } }))}
                    className="px-3.5 py-1.5 bg-[#0F2E23] hover:bg-[#164E3D] text-[#D4AF37] font-bold text-xs uppercase tracking-wider rounded-lg transition cursor-pointer shrink-0"
                  >
                    Get Access Pass
                  </button>
                </div>
              )}


              
              <form onSubmit={handleUpdateProfile} className="space-y-6 max-w-md">
                <div className="space-y-1">
                  <label className="text-xs text-gray-500 font-semibold block">Full Name</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2 border border-beige text-xs focus:outline-none focus:border-primary rounded"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs text-gray-500 font-semibold block">Email Address</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2 border border-beige text-xs focus:outline-none focus:border-primary rounded"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs text-gray-500 font-semibold block">Phone Number</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="10-digit mobile number"
                    maxLength={10}
                    className="w-full px-3 py-2 border border-beige text-xs focus:outline-none focus:border-primary rounded"
                  />
                </div>

                {/* Password Change Section */}
                <div className="pt-4 border-t border-beige/80 space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-primary uppercase tracking-wider">
                      Change Password
                    </label>
                  </div>

                  {/* 1. Current Password */}
                  <div className="space-y-1">
                    <label className="text-xs text-gray-600 font-semibold flex items-center justify-between">
                      <span>Current Password</span>
                      {currentPassword && (
                        <span className="text-[10px] text-gray-400">Required to change password</span>
                      )}
                    </label>
                    <div className="relative">
                      <input
                        type={showCurrentPassword ? 'text' : 'password'}
                        placeholder="Current Password *"
                        value={currentPassword}
                        onChange={(e) => {
                          const val = e.target.value;
                          setCurrentPassword(val);
                          if (currentPasswordError) {
                            setCurrentPasswordError('');
                          }
                          if (newPassword) {
                            setNewPasswordError(validateNewPassword(newPassword, val));
                          }
                        }}
                        className={`w-full pl-3 pr-10 py-2.5 border rounded-xl text-xs md:text-sm focus:outline-none transition font-medium ${
                          currentPasswordError
                            ? 'border-red-500 ring-2 ring-red-100 text-red-900 bg-red-50/20'
                            : 'border-slate-200 focus:border-[#15559c] focus:ring-2 focus:ring-blue-100 bg-slate-50/50 hover:bg-white'
                        }`}
                        name="change-pwd-current"
                        autoComplete="new-password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#15559c] transition p-1 cursor-pointer"
                        title={showCurrentPassword ? 'Hide Password' : 'View Password'}
                      >
                        {showCurrentPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                    {currentPasswordError && (
                      <p className="text-[10px] font-bold text-red-500 pl-1 leading-tight">{currentPasswordError}</p>
                    )}
                  </div>

                  {/* 2. New Password */}
                  <div className="space-y-1">
                    <label className="text-xs text-slate-700 font-semibold flex items-center justify-between">
                      <span>New Password</span>
                    </label>
                    <div className="relative">
                      <input
                        type={showNewPassword ? 'text' : 'password'}
                        maxLength={10}
                        placeholder="Password *"
                        value={newPassword}
                        onChange={(e) => {
                          const val = e.target.value;
                          setNewPassword(val);
                          setNewPasswordError(validateNewPassword(val, currentPassword));
                        }}
                        className={`w-full pl-3 pr-10 py-2.5 border rounded-xl text-xs md:text-sm focus:outline-none transition bg-white ${
                          newPasswordError
                            ? 'border-red-500 ring-2 ring-red-100 text-red-900'
                            : 'border-slate-200 focus:border-[#15559c] focus:ring-2 focus:ring-blue-100'
                        }`}
                        autoComplete="new-password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword(!showNewPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#15559c] transition p-1 cursor-pointer"
                        title={showNewPassword ? 'Hide Password' : 'View Password'}
                      >
                        {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                    {newPasswordError && (
                      <p className="text-[10px] font-bold text-red-500 pl-1 leading-tight">{newPasswordError}</p>
                    )}

                    {/* Password Rules Badge */}
                    <div className="bg-blue-50/60 p-2.5 rounded-lg text-[10px] text-[#0f3d6b] font-medium space-y-0.5 border border-blue-100">
                      <span className="font-bold text-[#15559c] block">Password Rules (Max 10 chars):</span>
                      <p>• At least 1 Capital (A-Z), 1 Small (a-z), 1 Number (0-9), & 1 Special char (!@#$%^&*)</p>
                    </div>
                  </div>

                  {/* 3. Re-enter New Password */}
                  <div className="space-y-1">
                    <label className="text-xs text-gray-600 font-semibold flex items-center justify-between">
                      <span>Re-enter New Password</span>
                      {confirmPassword.length > 0 && (
                        <span className={`text-[10px] font-bold flex items-center gap-1 ${confirmPassword === newPassword ? "text-emerald-600" : "text-amber-600"}`}>
                          {confirmPassword === newPassword ? (
                            <>✓ Passwords match</>
                          ) : (
                            <>⚠️ Passwords do not match</>
                          )}
                        </span>
                      )}
                    </label>
                    <div className="relative">
                      <input
                        type={showConfirmPassword ? 'text' : 'password'}
                        maxLength={10}
                        placeholder="Re-enter your new password *"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className={`w-full pl-3 pr-10 py-2.5 border rounded-xl text-xs md:text-sm focus:outline-none transition font-medium ${
                          confirmPassword && confirmPassword !== newPassword
                            ? 'border-amber-400 ring-2 ring-amber-100 text-amber-900 bg-amber-50/20'
                            : 'border-slate-200 focus:border-[#15559c] focus:ring-2 focus:ring-blue-100 bg-slate-50/50 hover:bg-white'
                        }`}
                        autoComplete="new-password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#15559c] transition p-1 cursor-pointer"
                        title={showConfirmPassword ? 'Hide Password' : 'View Password'}
                      >
                        {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isUpdatingProfile}
                  className="btn-premium py-2 text-xs flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isUpdatingProfile ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-[#D4AF37] border-t-transparent rounded-full animate-spin" />
                      UPDATING DETAILS...
                    </>
                  ) : (
                    'UPDATE DETAILS'
                  )}
                </button>
              </form>
            </div>
          )}

          {/* =========================================================================
              TAB: PET RELOCATION & TRANSPORT ENQUIRIES & BOOKINGS
             ========================================================================= */}
          {activeTab === 'transport-enquiries' && (
            <div id="section-transport-enquiries" className="space-y-6 scroll-mt-24">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-beige pb-4">
                <div>
                  <h2 className="font-serif text-lg font-bold text-primary">
                    My Pet Relocation Requests & Bookings ({userTransportEnquiries.length})
                  </h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Track real-time status of your relocation bookings, driver assignments, transporter quotes, and journey schedules.
                  </p>
                </div>

                {userTransportEnquiries.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (user) {
                        setRelocContactName(user.name || '');
                        setRelocContactPhone(user.mobile || user.phone || '');
                      }
                      setShowNewRelocationModal(true);
                    }}
                    className="px-3.5 py-2 bg-[#0F2E23] hover:bg-[#163f30] text-[#d4af37] hover:text-white rounded-lg text-xs font-bold transition flex items-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <Plus size={14} />
                    <span>New Relocation Request</span>
                  </button>
                )}
              </div>

              {userTransportEnquiries.length === 0 ? (
                <div className="p-4 lg:p-10 border border-dashed border-[#d4af37]/40 rounded-2xl text-center space-y-3 bg-[#fdfaf2] shadow-sm">
                  <div className="w-14 h-14 bg-[#f8efcd] text-[#0F2E23] rounded-full flex items-center justify-center mx-auto border border-[#e6c968]">
                    <Truck size={24} />
                  </div>
                  <h3 className="font-serif text-lg font-bold text-[#0F2E23]">No Relocation Requests Submitted Yet</h3>
                  <p className="text-xs text-gray-500 max-w-md mx-auto leading-relaxed">
                    Planning to move your dog, cat, or bird across cities? Submit a quick request or book a certified transporter for doorstep relocation.
                  </p>
                  <div className="pt-3 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        if (user) {
                          setRelocContactName(user.name || '');
                          setRelocContactPhone(user.mobile || user.phone || '');
                        }
                        setShowNewRelocationModal(true);
                      }}
                      className="px-5 py-2.5 bg-[#0F2E23] text-[#d4af37] hover:text-white hover:bg-[#163f30] rounded-xl text-xs font-bold shadow transition inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus size={14} />
                      <span>New Relocation Request</span>
                    </button>
                    <Link
                      to="/transport"
                      className="px-5 py-2.5 bg-white border border-[#d4af37] text-[#0F2E23] hover:bg-stone-50 rounded-xl text-xs font-bold shadow-sm transition inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Sparkles size={14} />
                      <span>Explore Pet Transport Services</span>
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {userTransportEnquiries.map((enq) => {
                    const isBooking = enq.requestType === 'booking' || enq.id?.startsWith('TRP-BK');
                    const isConfirmed = enq.status === 'Confirmed' || enq.status?.includes('Confirmed');
                    const hasQuote = isBooking || enq.status === 'Quote Sent' || !!enq.quoteAmount;

                    return (
                      <div
                        key={enq.id}
                        className="border border-beige p-5 rounded-2xl bg-white shadow-sm space-y-4 hover:border-primary/40 transition"
                      >
                        {/* Header & Status */}
                        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-beige/60 pb-3">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-[#f8efcd] text-[#0F2E23] rounded-full flex items-center justify-center border border-[#e6c968] shrink-0">
                              <Truck size={18} />
                            </div>
                            <div className="space-y-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-bold text-primary font-serif">{enq.providerName}</span>
                                <span className="font-mono text-xs font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md">
                                  ID: {enq.id}
                                </span>
                                {isBooking ? (
                                  <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded-md border border-emerald-300 flex items-center gap-1">
                                    <CircleCheck size={11} /> Booked Relocation
                                  </span>
                                ) : (
                                  <span className="bg-blue-100 text-blue-800 text-[10px] font-bold px-2 py-0.5 rounded-md border border-blue-300 flex items-center gap-1">
                                    <FileText size={11} /> Relocation Request
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-gray-500 font-medium">
                                Submitted on: {new Date(enq.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`text-[10px] font-extrabold uppercase tracking-wider px-3 py-1 rounded-full ${
                              isConfirmed || enq.status === 'Completed'
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                : hasQuote
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                : enq.status?.includes('Pending') || enq.status === 'Under Review'
                                ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                : 'bg-blue-100 text-blue-800 border border-blue-300'
                            }`}>
                              {enq.status}
                            </span>
                          </div>
                        </div>

                        {/* Route & Pet Specs */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 bg-sand/30 p-3.5 rounded-xl border border-beige/70 text-xs">
                          <div>
                            <span className="text-[10px] font-bold uppercase text-gray-400 block">Route / Hub</span>
                            <strong className="text-gray-800">
                              {enq.departureCity && enq.destinationCity && enq.departureCity !== enq.destinationCity
                                ? `${enq.departureCity} ➔ ${enq.destinationCity}`
                                : (enq.location || `${enq.departureCity || 'Pickup Hub'} ➔ ${enq.destinationCity || 'Drop Hub'}`)}
                            </strong>
                            <span className="text-[10px] text-gray-500 block">({enq.relocationType || enq.packageName || 'Relocation'})</span>
                          </div>
                          <div>
                            <span className="text-[10px] font-bold uppercase text-gray-400 block">Pet</span>
                            <strong className="text-gray-800">
                              {enq.petName ? `${enq.petName} (${enq.petBreed || 'Pet'})` : (enq.petBreed || 'Pet')} ({enq.petSpecies || 'Dog'})
                            </strong>
                            <span className="text-[10px] text-gray-500 block">
                              {enq.petGender ? `${enq.petGender}, ` : ''}{enq.petAge || (enq.petWeight ? `${enq.petWeight} kg` : 'Standard Weight')}
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] font-bold uppercase text-gray-400 block">Travel Date</span>
                            <strong className="text-gray-800">{enq.expectedDate || enq.bookingDate || enq.travelDate || enq.date || 'Flexible'}</strong>
                            <span className="text-[10px] text-gray-500 block">
                              {enq.timeSlot ? enq.timeSlot : (Array.isArray(enq.preferredModes) ? enq.preferredModes.join(', ') : (enq.preferredModes || 'AC Cab / Pet Transport'))}
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] font-bold uppercase text-gray-400 block">Safety & Care</span>
                            <strong className="text-gray-800">{enq.vaccinationStatus || enq.crateRequirement || 'Sanitized Carrier Included'}</strong>
                            <span className="text-[10px] text-gray-500 block">{enq.travelFriendly || (enq.crateRequirement ? 'Verified Crate' : 'Travel Friendly')}</span>
                          </div>
                        </div>

                        {/* Customer Note */}
                        {(enq.note || enq.notes) && (
                          <div className="text-xs text-gray-600 italic bg-white p-2.5 rounded-lg border border-beige/60">
                            <strong>My Note:</strong> "{enq.note || enq.notes}"
                          </div>
                        )}

                        {/* Transporter Response / Official Confirmation */}
                        {enq.providerReply || isBooking || hasQuote || isConfirmed ? (
                          <div className="bg-emerald-50 p-4 rounded-xl border border-emerald-200 text-xs space-y-2">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-1.5 font-bold text-emerald-900">
                                <ShieldCheck size={15} className="text-emerald-700" />
                                <span>
                                  {isBooking ? 'Relocation Booking Confirmed & Coordinator Prepped' : 'Official Quotation & Travel Plan from Transporter'}
                                </span>
                              </div>
                              {(enq.quoteAmount || enq.packagePrice || enq.totalAmount || enq.fee) && (
                                <span className="text-base font-serif font-extrabold text-[#0F2E23]">
                                  ₹{Number(enq.quoteAmount || enq.packagePrice || enq.totalAmount || enq.fee).toLocaleString('en-IN')}
                                </span>
                              )}
                            </div>
                            <p className="text-slate-700">
                              {enq.providerReply || `Booking confirmed! Assigned coordinator (${enq.leadCoordinator || 'Logistics Lead'}) will coordinate pre-transit pickup for ${enq.petName || 'your pet'}.`}
                            </p>

                            <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                              <span className="text-[10px] text-emerald-700 font-semibold">
                                ✓ Sanitized Crate & Live WhatsApp Updates Included
                              </span>
                              <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 w-full sm:w-auto">
                                <button
                                  type="button"
                                  onClick={() => handleDownloadBookingBill(enq)}
                                  className="bg-[#0F2E23] hover:bg-[#163f30] text-[#D4AF37] hover:text-white font-bold text-[11px] uppercase tracking-wider px-3 py-1.5 rounded-lg transition inline-flex items-center gap-1.5 cursor-pointer shadow-xs active:scale-95 shrink-0"
                                  title="Download official bill in PDF format"
                                >
                                  <Download size={12} />
                                  <span>Download Bill (PDF)</span>
                                </button>
                                {enq.coordinatorPhone || enq.driverPhone || import.meta.env?.VITE_WHATSAPP_NUMBER ? (
                                  <a
                                    href={`https://wa.me/${(enq.coordinatorPhone || enq.driverPhone || import.meta.env.VITE_WHATSAPP_NUMBER || '919876543210').replace(/\D/g, '')}?text=Hello%2C%20I%20am%20following%20up%20on%20relocation%20${isBooking ? 'booking' : 'request'}%20${enq.id}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-[11px] uppercase tracking-wider px-3.5 py-1.5 rounded-lg transition inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <MessageSquare size={13} /> Chat with Coordinator
                                  </a>
                                ) : (
                                  <Link
                                    to="/contact"
                                    className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-[11px] uppercase tracking-wider px-3.5 py-1.5 rounded-lg transition inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <MessageSquare size={13} /> Contact Support Desk
                                  </Link>
                                )}
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-amber-700 bg-amber-50 p-3 rounded-xl border border-amber-200">
                            <span className="flex items-center gap-1.5 font-semibold">
                              <Clock size={14} className="animate-spin text-amber-600 shrink-0" />
                              Transporter is reviewing vehicle availability & formulating your quote.
                            </span>
                            <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto pt-1 sm:pt-0 border-t border-amber-200/60 sm:border-0">
                              <span className="text-[10px] text-gray-500 font-medium">Expected in 1-2 hours</span>
                              {(enq.fee || enq.quoteAmount) && (
                                <button
                                  type="button"
                                  onClick={() => handleDownloadBookingBill(enq)}
                                  className="px-2.5 py-1 bg-[#0F2E23] text-[#D4AF37] hover:text-white rounded-md text-[10px] font-bold transition inline-flex items-center gap-1 cursor-pointer shrink-0"
                                  title="Download bill in PDF format"
                                >
                                  <Download size={10} /> Bill (PDF)
                                </button>
                              )}
                            </div>
                          </div>
                        )}

                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

        </div>

      </div>

      {/* Payment Bill / Tax Invoice Modal */}
      {showBillModal && isValidPaidMembership && membership && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-200 text-slate-800 relative">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <img src="/logo.png" alt="Josh Pets Hub" className="h-10 w-auto object-contain" />
                <div>
                  <div className="text-xl font-black text-[#0F2E23] tracking-wide">
                    JOSH PETS <span className="text-[#D4AF37]">HUB</span>
                  </div>
                  <p className="text-[10px] text-slate-400 uppercase tracking-wider font-bold">Official Payment Bill & Tax Invoice</p>
                </div>
              </div>
              <button
                onClick={() => setShowBillModal(false)}
                className="text-slate-400 hover:text-slate-700 p-1.5 rounded-full hover:bg-slate-100 transition cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 sm:p-5 space-y-3.5 text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200/60">
                <span className="text-slate-500 font-bold uppercase text-[10px] tracking-wider">Invoice / Txn ID</span>
                <span className="font-mono font-black text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200">
                  {membership.transactionId}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 pb-2 border-b border-slate-200/60">
                <div>
                  <span className="text-slate-400 font-extrabold uppercase text-[9px] tracking-wider block">Billed To</span>
                  <strong className="text-slate-900 block text-xs">{user?.name}</strong>
                  <span className="text-slate-500 text-[11px] block">{user?.email}</span>
                </div>
                <div className="text-right">
                  <span className="text-slate-400 font-extrabold uppercase text-[9px] tracking-wider block">Payment Date</span>
                  <strong className="text-slate-900 block text-xs">
                    {membership.activatedAt ? new Date(membership.activatedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </strong>
                  <span className="text-emerald-600 font-bold text-[10px]">● Paid via {membership.paymentMethod || 'UPI'}</span>
                </div>
              </div>

              <div className="space-y-1.5 pb-2 border-b border-slate-200/60">
                <div className="flex justify-between items-center text-slate-700">
                  <span className="font-bold">{membership.packageName || (membership.tier === 'VIP' ? 'VIP All-Access & Priority Pass' : 'Standard Service Access Pass')}</span>
                  <span className="font-bold">₹{(membership.basePrice || (membership.tier === 'VIP' ? 499 : 199)).toFixed(2)}</span>
                </div>
                <div className="flex justify-between items-center text-[11px] text-slate-500">
                  <span>CGST (9%)</span>
                  <span>₹{((membership.basePrice || (membership.tier === 'VIP' ? 499 : 199)) * 0.09).toFixed(2)}</span>
                </div>
                <div className="flex justify-between items-center text-[11px] text-slate-500">
                  <span>SGST (9%)</span>
                  <span>₹{((membership.basePrice || (membership.tier === 'VIP' ? 499 : 199)) * 0.09).toFixed(2)}</span>
                </div>
              </div>

              <div className="flex justify-between items-center text-sm font-black text-[#0F2E23] pt-1">
                <span>Total Amount Paid</span>
                <span className="text-base text-emerald-700">
                  ₹{((membership.basePrice || (membership.tier === 'VIP' ? 499 : 199)) * 1.18).toFixed(2)}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 gap-2">
              <span className="text-[10px] text-slate-400 font-medium">GSTIN: 29AABCU9603R1ZM</span>
              <button
                type="button"
                onClick={() => handleDownloadMembershipBill(membership)}
                className="px-4 py-2 bg-[#0F2E23] hover:bg-[#163f30] text-[#D4AF37] rounded-xl text-xs font-black uppercase tracking-wider transition flex items-center gap-1.5 cursor-pointer active:scale-95"
              >
                <Download size={13} />
                <span>Download Bill</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Logout Confirmation Modal */}
      <LogoutConfirmModal
        isOpen={showLogoutConfirm}
        onClose={() => setShowLogoutConfirm(false)}
        onConfirm={handleConfirmLogout}
        userName={user?.name}
      />

      {/* ================= MODAL: NEW PET RELOCATION REQUEST ================= */}
      {showNewRelocationModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-2xl w-full p-5 sm:p-7 shadow-2xl border border-stone-200 space-y-5 max-h-[90vh] overflow-y-auto">
            {/* Header */}
            <div className="flex justify-between items-center border-b border-beige pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#f8efcd] text-[#0F2E23] flex items-center justify-center border border-[#e6c968]">
                  <Truck size={20} />
                </div>
                <div>
                  <h3 className="font-serif font-bold text-base sm:text-lg text-[#0F2E23]">New Pet Relocation Request</h3>
                  <p className="text-xs text-gray-500">Doorstep cab, railway 1st AC, or air shipment with veterinary care</p>
                </div>
              </div>
              <button 
                type="button"
                onClick={() => setShowNewRelocationModal(false)}
                className="p-1.5 rounded-full text-gray-400 hover:text-black hover:bg-gray-100 transition cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleCreateRelocationRequest} className="space-y-4 text-xs">
              {/* 1. Pet Details */}
              <div className="space-y-2 bg-[#fdfaf2] p-3.5 rounded-xl border border-[#e6c968]/50">
                <span className="text-[10px] font-bold uppercase text-[#0F2E23] tracking-wider block">1. Pet Information</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  <div>
                    <label className="text-[10px] font-semibold text-gray-500 block mb-1">Pet Species *</label>
                    <select
                      value={relocPetSpecies}
                      onChange={(e) => setRelocPetSpecies(e.target.value)}
                      className="w-full bg-white border border-stone-200 rounded-lg px-2.5 py-2 text-xs focus:outline-none focus:border-[#0F2E23]"
                    >
                      <option value="Dog">Dog</option>
                      <option value="Cat">Cat</option>
                      <option value="Bird">Bird</option>
                      <option value="Rabbit">Rabbit</option>
                      <option value="Other">Other Pet</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-gray-500 block mb-1">Pet Name *</label>
                    <input
                      type="text"
                      placeholder="e.g. Bruno"
                      required
                      value={relocPetName}
                      onChange={(e) => setRelocPetName(e.target.value)}
                      className="w-full bg-white border border-stone-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-[#0F2E23]"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-gray-500 block mb-1">Breed *</label>
                    <input
                      type="text"
                      placeholder="e.g. Golden Retriever"
                      required
                      value={relocPetBreed}
                      onChange={(e) => setRelocPetBreed(e.target.value)}
                      className="w-full bg-white border border-stone-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-[#0F2E23]"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-gray-500 block mb-1">Age (Optional)</label>
                    <input
                      type="text"
                      placeholder="e.g. 2 Years"
                      value={relocPetAge}
                      onChange={(e) => setRelocPetAge(e.target.value)}
                      className="w-full bg-white border border-stone-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-[#0F2E23]"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-gray-500 block mb-1">Weight (Optional)</label>
                    <input
                      type="text"
                      placeholder="e.g. 15 kg"
                      value={relocPetWeight}
                      onChange={(e) => setRelocPetWeight(e.target.value)}
                      className="w-full bg-white border border-stone-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-[#0F2E23]"
                    />
                  </div>
                </div>
              </div>

              {/* 2. Route & Journey Details */}
              <div className="space-y-2 bg-[#fdfaf2] p-3.5 rounded-xl border border-[#e6c968]/50">
                <span className="text-[10px] font-bold uppercase text-[#0F2E23] tracking-wider block">2. Travel & Route Details</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] font-semibold text-gray-500 block mb-1">Relocation Type *</label>
                    <select
                      value={relocType}
                      onChange={(e) => setRelocType(e.target.value)}
                      className="w-full bg-white border border-stone-200 rounded-lg px-2.5 py-2 text-xs focus:outline-none focus:border-[#0F2E23]"
                    >
                      <option value="Inter-State Relocation">Inter-State Relocation</option>
                      <option value="Intra-City Pet Taxi">Intra-City Pet Taxi</option>
                      <option value="International Air Relocation">International Air Relocation</option>
                      <option value="Airport Pickup & Transit">Airport Pickup & Transit</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-gray-500 block mb-1">Preferred Transit Mode</label>
                    <select
                      value={relocMode}
                      onChange={(e) => setRelocMode(e.target.value)}
                      className="w-full bg-white border border-stone-200 rounded-lg px-2.5 py-2 text-xs focus:outline-none focus:border-[#0F2E23]"
                    >
                      <option value="Road AC Pet Cab">Road AC Dedicated Pet Cab</option>
                      <option value="Indian Railways 1st AC">Indian Railways 1st AC Coupé</option>
                      <option value="Domestic Air Flight">Domestic Air Cargo / Cabin</option>
                      <option value="Express Doorstep Multimodal">Express Doorstep Multimodal</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-gray-500 block mb-1">Pickup City / Hub *</label>
                    <input
                      type="text"
                      placeholder="e.g. Mumbai / Delhi"
                      required
                      value={relocDepCity}
                      onChange={(e) => setRelocDepCity(e.target.value)}
                      className="w-full bg-white border border-stone-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-[#0F2E23]"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-gray-500 block mb-1">Destination City / Hub *</label>
                    <input
                      type="text"
                      placeholder="e.g. Bengaluru / Hyderabad"
                      required
                      value={relocDestCity}
                      onChange={(e) => setRelocDestCity(e.target.value)}
                      className="w-full bg-white border border-stone-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-[#0F2E23]"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-gray-500 block mb-1">Expected Travel Date</label>
                    <input
                      type="date"
                      min={new Date().toISOString().split('T')[0]}
                      value={relocDate}
                      onChange={(e) => setRelocDate(e.target.value)}
                      className="w-full bg-white border border-stone-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-[#0F2E23]"
                    />
                  </div>
                </div>
              </div>

              {/* 3. Contact & Care Notes */}
              <div className="space-y-2 bg-[#fdfaf2] p-3.5 rounded-xl border border-[#e6c968]/50">
                <span className="text-[10px] font-bold uppercase text-[#0F2E23] tracking-wider block">3. Contact & Special Notes</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] font-semibold text-gray-500 block mb-1">Contact Person Name</label>
                    <input
                      type="text"
                      placeholder="Your Full Name"
                      value={relocContactName}
                      onChange={(e) => setRelocContactName(e.target.value)}
                      className="w-full bg-white border border-stone-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-[#0F2E23]"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-gray-500 block mb-1">10-Digit Mobile Number *</label>
                    <input
                      type="tel"
                      placeholder="10-digit mobile number"
                      required
                      maxLength={10}
                      value={relocContactPhone}
                      onChange={(e) => setRelocContactPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      className="w-full bg-white border border-stone-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-[#0F2E23]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-[10px] font-semibold text-gray-500 block mb-1">Notes / Health Instructions (Optional)</label>
                    <textarea
                      rows={2}
                      placeholder="e.g. Pet requires frequent water breaks and familiar blanket in crate..."
                      value={relocNote}
                      onChange={(e) => setRelocNote(e.target.value)}
                      className="w-full bg-white border border-stone-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-[#0F2E23]"
                    />
                  </div>
                </div>
              </div>

              {/* Buttons */}
              <div className="pt-2 flex flex-col sm:flex-row justify-end gap-2 border-t border-beige">
                <button
                  type="button"
                  onClick={() => setShowNewRelocationModal(false)}
                  className="px-4 py-2.5 border border-stone-300 rounded-xl text-slate-700 font-bold hover:bg-stone-50 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingRelocation}
                  className="px-6 py-2.5 bg-[#0F2E23] hover:bg-black text-[#ffd000] font-bold rounded-xl transition shadow-md flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingRelocation ? (
                    <>
                      <div className="w-3 h-3 border-2 border-[#ffd000] border-t-transparent rounded-full animate-spin"></div>
                      SUBMITTING...
                    </>
                  ) : (
                    <>
                      <Check size={14} />
                      <span>Submit Relocation Request</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};

export default AccountDashboard;
