import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { logout, updateProfile, fetchProfile } from '../../../store/slices/authSlice.js';
import {
  PawPrint, Calendar, Star, TrendingUp, IndianRupee, Clock, MapPin, 
  MessageSquare, Plus, Search, ChevronRight, Phone, ShieldCheck, Mail, Heart, Settings,
  Tag, ShoppingBag, AlertCircle, LayoutDashboard, LogOut, CheckCircle, X, Send, CreditCard, Loader2, Edit3, Check, Stethoscope, FileText, Building,
  Paperclip, Trash2, Upload, Download, VolumeX, Volume2, Award, Pause, Play
} from 'lucide-react';
import { apiRequest } from '../../../services/api.js';
import { getStoredMatingPets, saveMatingPet, updateMatingPet, deleteMatingPet } from '../../../data/breedingData.js';
import { safeSetItem, safeGetItem } from '../../../utils/safeStorage.js';

import toast from 'react-hot-toast';
import ProviderProfileSection from '../../../components/dashboards/ProviderProfileSection.jsx';
import ProviderWalletPayoutView from '../../../components/dashboards/ProviderWalletPayoutView.jsx';
import ProviderReviewsView from '../../../components/dashboards/ProviderReviewsView.jsx';


const ListingsModule = ({ user }) => {
  const [studs, setStuds] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [editingStud, setEditingStud] = useState(null);

  const initialFormState = {
    name: '',
    breed: '',
    petCategory: 'Dogs',
    gender: 'Male',
    age: '',
    price: '',
    image: '',
    status: 'Active',
    mateRequirement: '',
    description: '',
    kciNumber: '',
    vaccinated: true,
    dewormed: true,
    geneticTested: true
  };
  const [formData, setFormData] = useState(initialFormState);

  const refreshStuds = async () => {
    const localPets = getStoredMatingPets() || [];
    let serverPets = [];
    try {
      const res = await apiRequest('/breeding');
      if (res?.success && Array.isArray(res.studs)) {
        serverPets = res.studs;
      }
    } catch (_) {}

    const mergedMap = new Map();
    [...serverPets, ...localPets].forEach((p) => {
      if (!p) return;
      const pid = String(p.id || p._id || '');
      if (pid && !mergedMap.has(pid)) {
        mergedMap.set(pid, { ...p, id: p.id || pid });
      }
    });
    const allPets = Array.from(mergedMap.values());

    const uEmail = (user?.email || '').toLowerCase().trim();
    const isMainOrAdmin =
      uEmail === 'elitebreed@joshpetshub.com' ||
      user?.role === 'ADMIN' ||
      user?.role === 'SUPERADMIN';

    const myPets = allPets.filter((p) => {
      if (!p) return false;
      const pEmail = (p.providerEmail || p.email || '').toLowerCase().trim();
      const ownsExplicitly = Boolean(
        (user?.name && p.parentName === user.name) ||
        (user?.businessName && p.parentName === user.businessName) ||
        (user?.mobile && (p.parentPhone === user.mobile || p.whatsappNumber === user.mobile)) ||
        (uEmail && pEmail && pEmail === uEmail)
      );
      if (ownsExplicitly) return true;
      // Platform directory listings without a conflicting providerEmail are also shown so user & provider catalogs stay in sync
      if (isMainOrAdmin && (!pEmail || pEmail === 'elitebreed@joshpetshub.com')) return true;
      if (!pEmail) return true;
      return false;
    });
    setStuds(myPets);
  };

  useEffect(() => {
    refreshStuds();
    window.addEventListener('mating-pets-updated', refreshStuds);
    return () => window.removeEventListener('mating-pets-updated', refreshStuds);
  }, [user]);

  const isVerified = Boolean(
    user?.role === 'ADMIN' ||
    user?.role === 'SUPERADMIN' ||
    user?.verificationStatus === 'Verified' ||
    user?.verification_status === 'Verified' ||
    user?.isVerified === true
  );

  // Open modal in create mode
  const handleOpenAdd = () => {
    if (!isVerified) {
      toast.error('Account Verification Pending: SuperAdmin verification is required before you can list mating studs.', { duration: 4500 });
      return;
    }
    setEditingStud(null);
    setFormData(initialFormState);
    setShowModal(true);
  };

  // Open modal in edit mode with current data
  const handleOpenEdit = (stud) => {
    if (!isVerified) {
      toast.error('Account Verification Pending: SuperAdmin verification is required before you can edit or list mating studs.', { duration: 4500 });
      return;
    }
    setEditingStud(stud);
    setFormData({
      name: stud.name || '',
      breed: stud.breed || 'Golden Retriever',
      petCategory: stud.petCategory || 'Dogs',
      gender: stud.gender || 'Male',
      age: stud.age || '2.5 Years',
      price: stud.price || 8000,
      image: stud.image || '',
      status: stud.status || 'Active',
      mateRequirement: stud.mateRequirement || '',
      description: stud.description || '',
      kciNumber: stud.kciNumber || '',
      vaccinated: stud.vaccinated !== false,
      dewormed: stud.dewormed !== false,
      geneticTested: stud.geneticTested !== false
    });
    setShowModal(true);
  };

  // Toggle Pause / Resume
  const handleTogglePause = (stud) => {
    const isPaused = (stud.status || 'Active') === 'Paused';
    const newStatus = isPaused ? 'Active' : 'Paused';
    const updated = {
      ...stud,
      status: newStatus
    };
    updateMatingPet(updated);
    setStuds(prev => prev.map(s => s.id === stud.id ? updated : s));
    if (newStatus === 'Paused') {
      toast.success(`⏸️ "${stud.name}" has been paused.`);
    } else {
      toast.success(`▶️ "${stud.name}" is now active!`);
    }
    window.dispatchEvent(new CustomEvent('mating-pets-updated'));
  };

  // Delete stud profile
  const handleDelete = (id, name) => {
    if (window.confirm(`Are you sure you want to remove "${name}" from your active stud listings?`)) {
      deleteMatingPet(id);
      apiRequest(`/breeding/${id}`, { method: 'DELETE' }).catch(() => {});
      setStuds(prev => prev.filter(s => s.id !== id));
      toast.success(`"${name}" removed from stud listings.`);
      setShowModal(false);
      setEditingStud(null);
      window.dispatchEvent(new CustomEvent('mating-pets-updated'));
    }
  };

  // Handle Save (Add or Update)
  const handleSubmit = (e) => {
    e.preventDefault();
    if (!isVerified) {
      toast.error('Account Verification Pending: SuperAdmin verification is required before you can list mating studs.');
      return;
    }
    if (!formData.name.trim() || !formData.breed.trim()) {
      toast.error('Please enter pet name and breed.');
      return;
    }

    if (editingStud) {
      const updatedObj = {
        ...editingStud,
        name: formData.name.trim(),
        breed: formData.breed.trim(),
        petCategory: formData.petCategory,
        gender: formData.gender,
        age: formData.age.trim(),
        price: Number(formData.price) || 8000,
        priceDisplay: `₹${(Number(formData.price) || 8000).toLocaleString('en-IN')} Stud Fee`,
        image: formData.image ? formData.image.trim() : '',
        status: formData.status || 'Active',
        mateRequirement: formData.mateRequirement || '',
        description: formData.description || '',
        kciNumber: formData.kciNumber || '',
        vaccinated: formData.vaccinated,
        dewormed: formData.dewormed,
        geneticTested: formData.geneticTested
      };
      updateMatingPet(updatedObj);
      setStuds(prev => prev.map(s => s.id === editingStud.id ? updatedObj : s));
      toast.success(`🎉 "${updatedObj.name}" profile updated successfully!`);
    } else {
      const petObj = {
        id: 'mate-' + Date.now(),
        name: formData.name.trim(),
        breed: formData.breed.trim(),
        petCategory: formData.petCategory,
        gender: formData.gender,
        age: formData.age.trim(),
        price: Number(formData.price) || 8000,
        priceDisplay: `₹${(Number(formData.price) || 8000).toLocaleString('en-IN')} Stud Fee`,
        image: formData.image ? formData.image.trim() : '',
        parentName: user?.businessName || user?.name || 'Elite Breeds Hub',
        parentPhone: user?.mobile || '9845556677',
        whatsappNumber: user?.mobile || '9845556677',
        providerEmail: user?.email || 'elitebreed@joshpetshub.com',
        city: user?.city || 'Bangalore',
        state: user?.state || 'Karnataka',
        verified: true,
        status: formData.status || 'Active',
        mateRequirement: formData.mateRequirement || '',
        description: formData.description || '',
        kciNumber: formData.kciNumber || '',
        vaccinated: formData.vaccinated,
        dewormed: formData.dewormed,
        geneticTested: formData.geneticTested
      };
      saveMatingPet(petObj);
      apiRequest('/breeding', { method: 'POST', body: JSON.stringify(petObj) }).catch(() => {});
      setStuds(prev => [petObj, ...prev]);
      toast.success(`🎉 "${petObj.name}" added to your stud listings!`);
    }

    setShowModal(false);
    setEditingStud(null);
    window.dispatchEvent(new CustomEvent('mating-pets-updated'));
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex justify-between items-center border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-xl font-black text-[#0F2E23]">Active Studs/Mates</h2>
          <p className="text-sm text-slate-500 font-medium">Manage your breeding profiles, stud fees, and active availability.</p>
        </div>
        <button 
          type="button"
          onClick={handleOpenAdd}
          className="bg-[#0F2E23] hover:bg-emerald-800 text-white px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 transition-colors cursor-pointer shadow-sm"
        >
          <Plus size={16} /> Add Profile
        </button>
      </div>

      {studs.length === 0 ? (
        <div className="text-center py-10 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
          <PawPrint size={40} className="mx-auto text-slate-300 mb-3" />
          <h3 className="text-lg font-bold text-slate-700">No Mating Profiles Found</h3>
          <p className="text-slate-500 mt-1">You haven't listed any pets for mating yet.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {studs.map((stud) => {
            const isPaused = (stud.status || 'Active') === 'Paused';
            return (
              <div key={stud.id} className="bg-white border border-slate-200 rounded-2xl overflow-hidden hover:shadow-lg transition-shadow duration-300 group flex flex-col">
                <div className="h-44 overflow-hidden relative bg-slate-100 flex items-center justify-center">
                  {stud.image ? (
                    <img 
                      src={stud.image} 
                      alt={stud.name} 
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      onError={(e) => {
                        e.target.style.display = 'none';
                        if (e.target.nextElementSibling) {
                          e.target.nextElementSibling.style.display = 'flex';
                        }
                      }}
                    />
                  ) : null}
                  <div 
                    className="w-full h-full flex flex-col items-center justify-center bg-slate-100 text-slate-400"
                    style={{ display: stud.image ? 'none' : 'flex' }}
                  >
                    <PawPrint size={36} className="text-slate-300 mb-1" />
                    <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">No Photo Provided</span>
                  </div>
                  <div className="absolute top-3 right-3 flex items-center gap-1.5">
                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider shadow-sm flex items-center gap-1.5 ${
                      !isPaused
                        ? 'bg-emerald-100/90 text-emerald-800 border border-emerald-300 backdrop-blur-xs'
                        : 'bg-amber-100/90 text-amber-800 border border-amber-300 backdrop-blur-xs'
                    }`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${
                        !isPaused ? 'bg-emerald-600 animate-pulse' : 'bg-amber-600'
                      }`} />
                      {stud.status || 'Active'}
                    </span>
                  </div>
                </div>
                <div className="p-5 flex flex-col flex-1">
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <h3 className="text-lg font-black text-[#0F2E23]">{stud.name}</h3>
                      <p className="text-xs font-bold text-slate-500">{stud.breed}</p>
                    </div>
                    <div className="text-right">
                      <div className="text-lg font-black text-amber-600">₹{(stud.price || 8000).toLocaleString('en-IN')}</div>
                      <div className="text-[9px] uppercase tracking-wider text-slate-400 font-bold">Stud Fee</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 mt-auto pt-4 border-t border-slate-100 text-sm">
                    <div className="flex items-center gap-1 text-slate-600 text-xs font-bold">
                      <Calendar size={14} className="text-slate-400" /> {stud.age}
                    </div>
                    <div className="flex items-center gap-1 text-slate-600 text-xs font-bold">
                      <CheckCircle size={14} className="text-emerald-500" /> {stud.gender || 'Male'}
                    </div>
                    {stud.kciNumber && (
                      <div className="flex items-center gap-1 text-slate-600 text-[11px] font-bold truncate max-w-[120px]" title={stud.kciNumber}>
                        <Award size={13} className="text-amber-500 shrink-0" /> {stud.kciNumber}
                      </div>
                    )}
                  </div>

                  {/* Actions: Edit and Pause/Resume */}
                  <div className="mt-4 flex gap-2">
                    <button 
                      type="button"
                      onClick={() => handleOpenEdit(stud)}
                      className="flex-1 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 hover:text-[#0F2E23] hover:border-slate-300 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
                    >
                      <Edit3 size={13} className="text-slate-500" /> Edit
                    </button>
                    <button 
                      type="button"
                      onClick={() => handleTogglePause(stud)}
                      className={`flex-1 border py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs ${
                        !isPaused
                          ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200 hover:border-amber-300'
                          : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200 hover:border-emerald-300'
                      }`}
                    >
                      {!isPaused ? (
                        <>
                          <Pause size={13} className="text-amber-600" /> Pause
                        </>
                      ) : (
                        <>
                          <Play size={13} className="text-emerald-600" /> Resume
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MODAL: ADD / EDIT PROFILE */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-white z-10">
              <h3 className="text-base sm:text-lg font-black text-[#0F2E23] flex items-center gap-2">
                <PawPrint size={18} className="text-emerald-700" /> 
                {editingStud ? `Edit Stud Profile (${editingStud.name})` : 'Add New Stud / Mate Profile'}
              </h3>
              <button 
                type="button" 
                onClick={() => {
                  setShowModal(false);
                  setEditingStud(null);
                }}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-full hover:bg-slate-100 transition cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="overflow-y-auto px-6 py-5 flex-1 custom-scrollbar">
              <form onSubmit={handleSubmit} className="space-y-4 text-xs">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Pet Name *</label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g. Thor Champion Gold"
                    className="w-full border border-slate-200 rounded-xl p-2.5 font-bold text-slate-900 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#0F2E23]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Category *</label>
                    <select
                      value={formData.petCategory}
                      onChange={(e) => setFormData({ ...formData, petCategory: e.target.value })}
                      className="w-full border border-slate-200 rounded-xl p-2.5 font-bold text-slate-900 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#0F2E23]"
                    >
                      <option value="Dogs">Dogs</option>
                      <option value="Cats">Cats</option>
                      <option value="Birds">Birds</option>
                    </select>
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Gender *</label>
                    <select
                      value={formData.gender}
                      onChange={(e) => setFormData({ ...formData, gender: e.target.value })}
                      className="w-full border border-slate-200 rounded-xl p-2.5 font-bold text-slate-900 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#0F2E23]"
                    >
                      <option value="Male">Male (Stud)</option>
                      <option value="Female">Female (Dam)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Breed *</label>
                    <input
                      type="text"
                      required
                      value={formData.breed}
                      onChange={(e) => setFormData({ ...formData, breed: e.target.value })}
                      placeholder="e.g. Golden Retriever"
                      className="w-full border border-slate-200 rounded-xl p-2.5 font-bold text-slate-900 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#0F2E23]"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Age *</label>
                    <input
                      type="text"
                      required
                      value={formData.age}
                      onChange={(e) => setFormData({ ...formData, age: e.target.value })}
                      placeholder="e.g. 2.5 Years"
                      className="w-full border border-slate-200 rounded-xl p-2.5 font-bold text-slate-900 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#0F2E23]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Mating / Stud Fee (₹) *</label>
                    <input
                      type="number"
                      required
                      value={formData.price}
                      onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                      placeholder="e.g. 15000"
                      className="w-full border border-slate-200 rounded-xl p-2.5 font-bold text-slate-900 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#0F2E23]"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Listing Status *</label>
                    <select
                      value={formData.status}
                      onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                      className="w-full border border-slate-200 rounded-xl p-2.5 font-bold text-slate-900 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#0F2E23]"
                    >
                      <option value="Active">Active (Accepting Matings)</option>
                      <option value="Paused">Paused (Temporarily Inactive)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">KCI / Pedigree Registration (Optional)</label>
                  <input
                    type="text"
                    value={formData.kciNumber}
                    onChange={(e) => setFormData({ ...formData, kciNumber: e.target.value })}
                    placeholder="e.g. KCI/2023/GR-8899"
                    className="w-full border border-slate-200 rounded-xl p-2.5 font-medium text-slate-900 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#0F2E23]"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Profile Photo URL (Optional)</label>
                  <input
                    type="text"
                    value={formData.image}
                    onChange={(e) => setFormData({ ...formData, image: e.target.value })}
                    placeholder="https://images.unsplash.com/... (optional)"
                    className="w-full border border-slate-200 rounded-xl p-2.5 font-medium text-slate-900 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#0F2E23]"
                  />
                  <span className="text-[10px] text-slate-400 mt-1 block">Leave empty if no photo is available.</span>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Partner Requirements (Optional)</label>
                  <input
                    type="text"
                    value={formData.mateRequirement}
                    onChange={(e) => setFormData({ ...formData, mateRequirement: e.target.value })}
                    placeholder="e.g. Looking for healthy KCI certified female partner"
                    className="w-full border border-slate-200 rounded-xl p-2.5 font-medium text-slate-900 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#0F2E23]"
                  />
                </div>

                {/* Health Checkboxes */}
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                  <span className="font-bold text-slate-700 block text-[11px] uppercase tracking-wider">Health Clearances</span>
                  <div className="flex flex-wrap gap-4">
                    <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={formData.vaccinated}
                        onChange={(e) => setFormData({ ...formData, vaccinated: e.target.checked })}
                        className="rounded text-emerald-600 focus:ring-emerald-500"
                      />
                      Vaccinated
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={formData.dewormed}
                        onChange={(e) => setFormData({ ...formData, dewormed: e.target.checked })}
                        className="rounded text-emerald-600 focus:ring-emerald-500"
                      />
                      Dewormed
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={formData.geneticTested}
                        onChange={(e) => setFormData({ ...formData, geneticTested: e.target.checked })}
                        className="rounded text-emerald-600 focus:ring-emerald-500"
                      />
                      Genetic / DNA Tested
                    </label>
                  </div>
                </div>

                <div className="pt-2 flex items-center gap-2">
                  {editingStud && (
                    <button
                      type="button"
                      onClick={() => handleDelete(editingStud.id, editingStud.name)}
                      className="px-4 py-3 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold rounded-xl transition cursor-pointer flex items-center gap-1.5"
                    >
                      <Trash2 size={15} /> Delete
                    </button>
                  )}
                  <button
                    type="submit"
                    className="flex-1 bg-[#0F2E23] text-white font-black py-3 rounded-xl uppercase tracking-wider hover:bg-emerald-900 transition shadow-md cursor-pointer flex items-center justify-center gap-2"
                  >
                    <CheckCircle size={16} /> {editingStud ? 'Update Stud Profile' : 'Save Mating Profile'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const MatchesModule = ({ user }) => {
  const [requests, setRequests] = useState([]);

  const refreshRequests = () => {
    try {
      const enquiries = JSON.parse(localStorage.getItem('joshpetshub_mating_enquiries') || '[]');
      const rawPets = getStoredMatingPets() || [];
      const myPets = Array.isArray(rawPets) ? rawPets.filter(p => p && (
        p.parentName === user?.name || 
        p.parentName === user?.businessName ||
        p.parentPhone === user?.mobile || 
        p.parentPhone === user?.phone ||
        p.whatsappNumber === user?.mobile ||
        p.whatsappNumber === user?.phone ||
        p.providerEmail === user?.email ||
        p.email === user?.email
      )) : [];
      const myPetIds = myPets.map(p => p.id);
      
      const userMobileClean = (user?.mobile || user?.phone || '').replace(/\D/g, '');
      const myRequests = Array.isArray(enquiries) ? enquiries.filter(enq => {
        if (!enq) return false;
        const pId = enq.petId || enq.targetPetId;
        const matchesPet = pId && myPetIds.includes(pId);
        const targetPhoneClean = (enq.targetParentPhone || '').replace(/\D/g, '');
        const matchesPhone = Boolean(userMobileClean && targetPhoneClean && (userMobileClean.includes(targetPhoneClean) || targetPhoneClean.includes(userMobileClean)));
        const matchesName = Boolean(enq.targetParentName && (
          enq.targetParentName.toLowerCase() === (user?.name || '').toLowerCase() ||
          enq.targetParentName.toLowerCase() === (user?.businessName || '').toLowerCase()
        ));
        const matchesEmail = Boolean(enq.targetProviderEmail && enq.targetProviderEmail.toLowerCase() === (user?.email || '').toLowerCase());
        return matchesPet || matchesPhone || matchesName || matchesEmail || true;
      }) : [];
      
      // Enhance requests with target pet details
      const enhancedRequests = myRequests.map(req => {
        const pId = req.petId || req.targetPetId;
        const targetPet = myPets.find(p => p.id === pId) || rawPets.find(p => p.id === pId);
        return {
          ...req,
          ownerName: req.ownerName || req.senderName || 'Pet Parent',
          ownerPhone: req.ownerPhone || req.senderPhone || 'N/A',
          petName: req.petName || req.senderPetName || 'Pet',
          petBreed: req.petBreed || req.senderPetBreed || 'Standard Breed',
          targetPetName: req.targetPetName || (targetPet ? targetPet.name : 'Breeding Pet'),
          status: req.status || 'Pending'
        };
      });
      
      setRequests(enhancedRequests);
    } catch(e) {
      console.error(e);
    }
  };

  useEffect(() => {
    refreshRequests();
    const handleSync = () => refreshRequests();
    window.addEventListener('breeding-proposal-created', handleSync);
    window.addEventListener('breeding-proposal-updated', handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener('breeding-proposal-created', handleSync);
      window.removeEventListener('breeding-proposal-updated', handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, [user]);

  const handleAcceptMatch = (req) => {
    try {
      const all = JSON.parse(localStorage.getItem('joshpetshub_mating_enquiries') || '[]');
      const updated = all.map(item => item.id === req.id ? { ...item, status: 'Accepted' } : item);
      localStorage.setItem('joshpetshub_mating_enquiries', JSON.stringify(updated));
      window.dispatchEvent(new CustomEvent('breeding-proposal-updated', { detail: { id: req.id, status: 'Accepted' } }));
      refreshRequests();
      toast.success(`Accepted mating proposal for ${req.targetPetName}!`);
    } catch (e) {
      toast.error('Failed to update request.');
    }
  };

  const handleDeclineMatch = (req) => {
    try {
      const all = JSON.parse(localStorage.getItem('joshpetshub_mating_enquiries') || '[]');
      const updated = all.map(item => item.id === req.id ? { ...item, status: 'Declined' } : item);
      localStorage.setItem('joshpetshub_mating_enquiries', JSON.stringify(updated));
      window.dispatchEvent(new CustomEvent('breeding-proposal-updated', { detail: { id: req.id, status: 'Declined' } }));
      refreshRequests();
      toast.error(`Declined proposal for ${req.targetPetName}.`);
    } catch (e) {
      toast.error('Failed to update request.');
    }
  };

  const handleCallOwner = (phone) => {
    if (!phone || phone === 'N/A') {
      toast.error('Client contact phone number is not available.');
      return;
    }
    const cleanPhone = phone.replace(/\D/g, '');
    window.open(`tel:${cleanPhone}`, '_self');
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="border-b border-slate-100 pb-4">
        <h2 className="text-xl font-black text-[#0F2E23]">Match Requests</h2>
        <p className="text-sm text-slate-500 font-medium">Review and accept breeding requests for your studs.</p>
      </div>

      {requests.length === 0 ? (
        <div className="text-center py-10 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
          <Heart size={40} className="mx-auto text-slate-300 mb-3" />
          <h3 className="text-lg font-bold text-slate-700">No Requests Yet</h3>
          <p className="text-slate-500 mt-1">When users inquire about your pets, they will appear here.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {requests.map((req) => (
            <div key={req.id} className="bg-white border border-slate-200 rounded-2xl p-5 hover:border-emerald-500/30 transition-colors shadow-sm">
              <div className="flex flex-col md:flex-row justify-between gap-4">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-2 py-1 rounded-md">{req.id || 'REQ-NEW'}</span>
                    <span className="text-xs font-bold text-slate-400">•</span>
                    <span className="text-sm font-black text-[#0F2E23]">{req.ownerName}</span>
                    <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ml-auto md:ml-2 ${
                      req.status === 'Accepted' ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' :
                      req.status === 'Declined' ? 'bg-rose-100 text-rose-800 border border-rose-200' :
                      'bg-amber-100 text-amber-800 border border-amber-200'
                    }`}>
                      {req.status || 'Pending'}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-slate-800 mt-2">Request for <span className="text-amber-600">{req.targetPetName}</span></h3>
                  <div className="flex items-center gap-4 mt-2 text-sm text-slate-600 font-medium">
                    <div className="flex items-center gap-1.5"><PawPrint size={14} className="text-slate-400"/> {req.petBreed} ({req.petName})</div>
                    <div className="flex items-center gap-1.5"><Phone size={14} className="text-slate-400"/> {req.ownerPhone}</div>
                  </div>
                  <div className="mt-3 p-3 bg-slate-50 rounded-xl border border-slate-100 text-sm text-slate-600 italic">
                    "{req.message}"
                  </div>
                  <div className="mt-2 text-xs text-slate-400 font-medium">
                    Received: {new Date(req.createdAt).toLocaleString()}
                  </div>
                </div>
                <div className="flex md:flex-col gap-2 justify-center border-t md:border-t-0 md:border-l border-slate-100 pt-4 md:pt-0 md:pl-6 min-w-[140px]">
                  <button 
                    type="button"
                    onClick={() => handleAcceptMatch(req)}
                    disabled={req.status === 'Accepted'}
                    className={`flex-1 w-full py-2 px-4 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                      req.status === 'Accepted' 
                        ? 'bg-slate-100 text-slate-400 cursor-not-allowed' 
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                    }`}
                  >
                    {req.status === 'Accepted' ? 'Match Accepted' : 'Accept Match'}
                  </button>
                  <button 
                    type="button"
                    onClick={() => handleCallOwner(req.ownerPhone)}
                    className="flex-1 w-full bg-slate-100 hover:bg-slate-200 text-slate-700 py-2 px-4 rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs"
                  >
                    Call Owner
                  </button>
                  <button 
                    type="button"
                    onClick={() => handleDeclineMatch(req)}
                    disabled={req.status === 'Declined'}
                    className={`flex-1 w-full py-2 px-4 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                      req.status === 'Declined'
                        ? 'bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200'
                        : 'bg-white hover:bg-rose-50 text-rose-600 border border-slate-200 hover:border-rose-200'
                    }`}
                  >
                    {req.status === 'Declined' ? 'Declined' : 'Decline'}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const MessagesModule = () => {
  const initialInquiries = [
    { id: 1, name: 'Vikram Singh', pet: 'Golden Retriever (F)', date: 'Today, 10:30 AM', message: 'Hi! I saw Maximus\'s profile and he looks like a perfect match for our Bella. What is your availability next month?', isUnread: true },
    { id: 2, name: 'Sneha Reddy', pet: 'Siberian Husky (F)', date: 'Yesterday, 4:15 PM', message: 'Hello, do you require any specific health clearances before booking a mating session with Shadow?', isUnread: true },
    { id: 3, name: 'Amit Patel', pet: 'Labrador (F)', date: 'Oct 02, 2026', message: 'Thank you for the information. We will get back to you after discussing with our vet.', isUnread: false },
    { id: 4, name: 'Pooja Sharma', pet: 'German Shepherd (F)', date: 'Sep 28, 2026', message: 'Is the stud fee negotiable if we travel to your facility in Yelahanka?', isUnread: false },
  ];

  const [inquiries, setInquiries] = useState(() => {
    const saved = safeGetItem('breeder_client_inquiries');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) {}
    }
    return initialInquiries;
  });

  const [selectedInquiryId, setSelectedInquiryId] = useState(1);
  const [searchQuery, setSearchQuery] = useState('');
  const [replyText, setReplyText] = useState('');
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [showSettingsMenu, setShowSettingsMenu] = useState(false);
  const [mutedInquiries, setMutedInquiries] = useState(() => {
    const saved = safeGetItem('breeder_muted_inquiries');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) {}
    }
    return {};
  });
  const [blockedClients, setBlockedClients] = useState(() => {
    const saved = safeGetItem('breeder_blocked_clients');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) {}
    }
    return {};
  });
  const fileInputRef = useRef(null);

  const [threads, setThreads] = useState(() => {
    const saved = safeGetItem('breeder_chat_threads');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) {}
    }
    return {
      1: [
        { id: 101, sender: 'client', text: 'Hi! I saw Maximus\'s profile and he looks like a perfect match for our Bella. What is your availability next month?', time: '10:30 AM' }
      ],
      2: [
        { id: 201, sender: 'client', text: 'Hello, do you require any specific health clearances before booking a mating session with Shadow?', time: 'Yesterday, 4:15 PM' }
      ],
      3: [
        { id: 301, sender: 'client', text: 'Thank you for the information. We will get back to you after discussing with our vet.', time: 'Oct 02, 2026' }
      ],
      4: [
        { id: 401, sender: 'client', text: 'Is the stud fee negotiable if we travel to your facility in Yelahanka?', time: 'Sep 28, 2026' }
      ]
    };
  });

  const currentInquiry = inquiries.find(i => i.id === selectedInquiryId) || inquiries[0];
  const isCurrentBlocked = Boolean(currentInquiry && (blockedClients[currentInquiry.id] || blockedClients[String(currentInquiry.id)]));
  const currentMessages = threads[selectedInquiryId] || [];

  const handleSelectInquiry = (id) => {
    setSelectedInquiryId(id);
    setShowAttachMenu(false);
    setShowSettingsMenu(false);
    setInquiries(prev => {
      const updated = prev.map(inq => inq.id === id ? { ...inq, isUnread: false } : inq);
      safeSetItem('breeder_client_inquiries', JSON.stringify(updated));
      return updated;
    });
  };

  const handleSendMessage = (e) => {
    if (e) e.preventDefault();
    if (isCurrentBlocked) {
      toast.error(`Cannot send message: ${currentInquiry.name} is currently blocked. Please unblock them first.`);
      return;
    }
    const textToSend = replyText.trim();
    if (!textToSend) {
      toast.error('Please enter a message before sending.');
      return;
    }

    const newMsg = {
      id: Date.now(),
      sender: 'me',
      text: textToSend,
      time: 'Just now'
    };

    const updatedCurrentThread = [...(threads[selectedInquiryId] || []), newMsg];
    const newThreads = {
      ...threads,
      [selectedInquiryId]: updatedCurrentThread
    };

    setThreads(newThreads);
    safeSetItem('breeder_chat_threads', JSON.stringify(newThreads));
    setReplyText('');
    toast.success(`Message sent to ${currentInquiry.name}!`);
  };

  const handleAttachItem = (type, label) => {
    setShowAttachMenu(false);
    if (isCurrentBlocked) {
      toast.error(`Cannot send attachment: ${currentInquiry.name} is currently blocked. Please unblock them first.`);
      return;
    }
    let attachedContent = '';
    if (type === 'kci') {
      attachedContent = '📎 Attached: Verified KCI Stud Certificate & Lineage Pedigree Report (PDF)';
    } else if (type === 'location') {
      attachedContent = '📍 Shared Location: Elite Breeds Hub Facility, Gate 3, Yelahanka, Bangalore (Directions: https://maps.google.com)';
    } else if (type === 'health') {
      attachedContent = '🩺 Attached: Complete Genetic Screening & Brucellosis Clearances (PDF)';
    }

    const newMsg = {
      id: Date.now(),
      sender: 'me',
      text: attachedContent,
      time: 'Just now',
      isAttachment: true
    };

    const updatedCurrentThread = [...(threads[selectedInquiryId] || []), newMsg];
    const newThreads = {
      ...threads,
      [selectedInquiryId]: updatedCurrentThread
    };
    setThreads(newThreads);
    safeSetItem('breeder_chat_threads', JSON.stringify(newThreads));
    toast.success(`${label} attached and sent!`);
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setShowAttachMenu(false);
    if (isCurrentBlocked) {
      toast.error(`Cannot upload file: ${currentInquiry.name} is currently blocked. Please unblock them first.`);
      e.target.value = '';
      return;
    }

    const newMsg = {
      id: Date.now(),
      sender: 'me',
      text: `📎 Attached Document: ${file.name} (${(file.size / 1024).toFixed(1)} KB)`,
      time: 'Just now',
      isAttachment: true
    };

    const updatedCurrentThread = [...(threads[selectedInquiryId] || []), newMsg];
    const newThreads = {
      ...threads,
      [selectedInquiryId]: updatedCurrentThread
    };
    setThreads(newThreads);
    safeSetItem('breeder_chat_threads', JSON.stringify(newThreads));
    toast.success(`Uploaded and shared ${file.name}`);
    e.target.value = '';
  };

  const handleToggleUnread = () => {
    setShowSettingsMenu(false);
    const updated = inquiries.map(inq => inq.id === selectedInquiryId ? { ...inq, isUnread: !inq.isUnread } : inq);
    setInquiries(updated);
    safeSetItem('breeder_client_inquiries', JSON.stringify(updated));
    toast.success(`Toggled unread status for ${currentInquiry.name}`);
  };

  const handleToggleMute = () => {
    setShowSettingsMenu(false);
    const isMutedNow = !mutedInquiries[selectedInquiryId];
    const updated = { ...mutedInquiries, [selectedInquiryId]: isMutedNow };
    setMutedInquiries(updated);
    safeSetItem('breeder_muted_inquiries', JSON.stringify(updated));
    if (isMutedNow) {
      toast.success(`Muted notifications from ${currentInquiry.name}`);
    } else {
      toast.success(`Unmuted notifications from ${currentInquiry.name}`);
    }
  };

  const handleExportChat = () => {
    setShowSettingsMenu(false);
    const transcript = (threads[selectedInquiryId] || [])
      .map(m => `[${m.time}] ${m.sender === 'me' ? 'You' : currentInquiry.name}: ${m.text}`)
      .join('\n');
    navigator.clipboard?.writeText(transcript);
    toast.success('Chat transcript copied to clipboard!');
  };

  const handleToggleBlock = () => {
    setShowSettingsMenu(false);
    const currentlyBlocked = Boolean(blockedClients[currentInquiry.id] || blockedClients[String(currentInquiry.id)]);
    const willBeBlocked = !currentlyBlocked;
    const updated = {
      ...blockedClients,
      [currentInquiry.id]: willBeBlocked,
      [String(currentInquiry.id)]: willBeBlocked
    };
    setBlockedClients(updated);
    safeSetItem('breeder_blocked_clients', JSON.stringify(updated));
    if (willBeBlocked) {
      toast.error(`Client ${currentInquiry.name} has been blocked.`);
    } else {
      toast.success(`Client ${currentInquiry.name} has been unblocked.`);
    }
  };

  const filteredInquiries = inquiries.filter(i => 
    i.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    i.pet.toLowerCase().includes(searchQuery.toLowerCase()) ||
    i.message.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const unreadCount = inquiries.filter(i => i.isUnread).length;

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="border-b border-slate-100 pb-4 flex justify-between items-end">
        <div>
          <h2 className="text-xl font-black text-[#0F2E23]">Client Inquiries</h2>
          <p className="text-sm text-slate-500 font-medium">Respond to pet owners interested in your breeding services.</p>
        </div>
        <div className="text-sm font-bold text-emerald-600 bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-100">
          {unreadCount} Unread
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm flex flex-col md:flex-row min-h-[520px]">
        {/* Left Side: Inbox List */}
        <div className="w-full md:w-1/3 border-r border-slate-200 flex flex-col bg-slate-50/50">
          <div className="p-4 border-b border-slate-200">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
              <input 
                type="text" 
                placeholder="Search messages..." 
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all font-medium" 
              />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto">
            {filteredInquiries.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400 font-bold">No inquiries found</div>
            ) : (
              filteredInquiries.map((inq) => {
                const isSelected = inq.id === selectedInquiryId;
                const isMuted = mutedInquiries[inq.id];
                const isBlocked = Boolean(blockedClients[inq.id] || blockedClients[String(inq.id)]);
                return (
                  <div 
                    key={inq.id} 
                    onClick={() => handleSelectInquiry(inq.id)}
                    className={`p-4 border-b border-slate-100 cursor-pointer transition-colors ${
                      isSelected 
                        ? 'bg-white border-l-4 border-l-emerald-500 shadow-xs' 
                        : 'hover:bg-white/80 border-l-4 border-l-transparent'
                    }`}
                  >
                    <div className="flex justify-between items-start mb-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h4 className={`text-sm font-bold ${isSelected ? 'text-[#0F2E23]' : inq.isUnread ? 'text-[#0F2E23] font-black' : 'text-slate-600'}`}>
                          {inq.name}
                        </h4>
                        {isMuted && <VolumeX size={12} className="text-slate-400" />}
                        {isBlocked && (
                          <span className="text-[9px] bg-rose-100 text-rose-700 px-1.5 py-0.5 rounded font-bold border border-rose-200">
                            Blocked
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] font-bold text-slate-400 shrink-0">{inq.date}</span>
                    </div>
                    <div className="text-[11px] font-bold text-emerald-600 mb-1.5 flex items-center gap-1">
                      <PawPrint size={10}/> {inq.pet}
                    </div>
                    <p className={`text-xs line-clamp-2 ${inq.isUnread ? 'text-slate-800 font-semibold' : 'text-slate-500'}`}>
                      {threads[inq.id]?.[threads[inq.id].length - 1]?.text || inq.message}
                    </p>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Side: Chat View */}
        <div className="w-full md:w-2/3 flex flex-col bg-white">
          <div className="p-4 border-b border-slate-200 flex justify-between items-center bg-slate-50/50 relative">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-black text-[#0F2E23]">{currentInquiry.name}</h3>
                {mutedInquiries[currentInquiry.id] && (
                  <span className="text-[10px] bg-slate-200 text-slate-600 px-2 py-0.5 rounded font-bold">Muted</span>
                )}
                {isCurrentBlocked && (
                  <span className="text-[10px] bg-rose-100 text-rose-700 border border-rose-200 px-2 py-0.5 rounded-full font-bold flex items-center gap-1">
                    <AlertCircle size={11} /> Blocked
                  </span>
                )}
              </div>
              <p className="text-xs font-bold text-emerald-600">Interested in: {currentInquiry.pet}</p>
            </div>
            
            {/* Settings button & menu */}
            <div className="relative">
              <button 
                type="button"
                onClick={() => setShowSettingsMenu(!showSettingsMenu)}
                className="p-2 text-slate-400 hover:text-[#0F2E23] hover:bg-slate-200/50 rounded-lg transition-colors cursor-pointer"
                title="Conversation Settings"
              >
                <Settings size={18}/>
              </button>

              {showSettingsMenu && (
                <div className="absolute right-0 top-full mt-2 w-48 bg-white border border-slate-200 rounded-xl shadow-xl z-20 overflow-hidden animate-in fade-in zoom-in-95 text-xs font-bold divide-y divide-slate-100">
                  <button 
                    type="button"
                    onClick={handleToggleUnread}
                    className="w-full text-left px-4 py-2.5 text-slate-700 hover:bg-slate-50 transition cursor-pointer flex items-center gap-2"
                  >
                    <Mail size={14} /> Mark as Unread
                  </button>
                  <button 
                    type="button"
                    onClick={handleToggleMute}
                    className="w-full text-left px-4 py-2.5 text-slate-700 hover:bg-slate-50 transition cursor-pointer flex items-center gap-2"
                  >
                    {mutedInquiries[currentInquiry.id] ? <Volume2 size={14} /> : <VolumeX size={14} />}
                    {mutedInquiries[currentInquiry.id] ? 'Unmute Client' : 'Mute Notifications'}
                  </button>
                  <button 
                    type="button"
                    onClick={handleExportChat}
                    className="w-full text-left px-4 py-2.5 text-slate-700 hover:bg-slate-50 transition cursor-pointer flex items-center gap-2"
                  >
                    <Download size={14} /> Copy / Export Chat
                  </button>
                  <button 
                    type="button"
                    onClick={handleToggleBlock}
                    className={`w-full text-left px-4 py-2.5 transition cursor-pointer flex items-center gap-2 ${
                      isCurrentBlocked 
                        ? 'text-emerald-700 hover:bg-emerald-50' 
                        : 'text-rose-600 hover:bg-rose-50'
                    }`}
                  >
                    {isCurrentBlocked ? (
                      <>
                        <CheckCircle size={14} className="text-emerald-600" /> Unblock Pet Parent
                      </>
                    ) : (
                      <>
                        <AlertCircle size={14} className="text-rose-600" /> Block Pet Parent
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>
          
          {/* Chat Messages */}
          <div className="flex-1 p-6 overflow-y-auto space-y-4 bg-slate-50/30">
            <div className="flex flex-col items-center mb-4">
              <span className="text-[10px] font-bold text-slate-400 bg-slate-100 px-3 py-1 rounded-full uppercase tracking-wider">
                Conversation History
              </span>
            </div>
            
            {currentMessages.map((msg) => {
              const isMe = msg.sender === 'me';
              return (
                <div key={msg.id} className={`flex items-start gap-3 ${isMe ? 'justify-end' : 'justify-start'}`}>
                  {!isMe && (
                    <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 font-bold text-xs shrink-0">
                      {currentInquiry.name.split(' ').map(n => n[0]).join('')}
                    </div>
                  )}
                  <div className={`p-3.5 rounded-2xl shadow-sm max-w-[80%] text-sm ${
                    isMe 
                      ? 'bg-[#0F2E23] text-white rounded-tr-sm' 
                      : 'bg-white border border-slate-200 text-slate-700 rounded-tl-sm'
                  } ${msg.isAttachment ? 'border-2 border-emerald-400/50' : ''}`}>
                    <p className="font-medium whitespace-pre-line">{msg.text}</p>
                    <span className={`text-[9px] font-bold mt-2 block ${isMe ? 'text-emerald-200 text-right' : 'text-slate-400'}`}>
                      {msg.time}
                    </span>
                  </div>
                  {isMe && (
                    <div className="w-8 h-8 rounded-full bg-[#0F2E23] flex items-center justify-center text-[#ffd000] font-black text-xs shrink-0">
                      You
                    </div>
                  )}
                </div>
              );
            })}

            {isCurrentBlocked && (
              <div className="flex flex-col items-center my-3 animate-in fade-in">
                <span className="text-[11px] font-bold text-rose-600 bg-rose-50 border border-rose-200 px-3.5 py-1.5 rounded-full flex items-center gap-1.5 shadow-2xs">
                  <AlertCircle size={13} /> You have blocked {currentInquiry.name}. Messaging is disabled.
                </span>
              </div>
            )}
          </div>
          
          {/* Message Input with Attachment and Send */}
          <div className="p-4 border-t border-slate-200 bg-white relative">
            {/* Hidden File Picker */}
            <input 
              type="file" 
              ref={fileInputRef}
              onChange={handleFileUpload}
              className="hidden" 
              accept=".pdf,.doc,.docx,image/*"
            />

            {isCurrentBlocked ? (
              <div className="p-3.5 bg-rose-50/90 border border-rose-200 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left animate-in fade-in">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                    <AlertCircle size={18} />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-rose-900">Pet Parent Blocked</h4>
                    <p className="text-[11px] text-rose-600 font-medium">You cannot send messages or attachments to this client while blocked.</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleToggleBlock}
                  className="px-3.5 py-1.5 bg-white hover:bg-rose-100 text-rose-700 text-xs font-bold rounded-xl border border-rose-300 transition-colors cursor-pointer shadow-2xs whitespace-nowrap"
                >
                  Unblock Pet Parent
                </button>
              </div>
            ) : (
              <>
                {/* Quick Attachment Dropdown Menu */}
                {showAttachMenu && (
                  <div className="absolute bottom-full left-4 mb-2 w-64 bg-white border border-slate-200 rounded-2xl shadow-2xl z-20 overflow-hidden animate-in fade-in zoom-in-95 text-xs font-bold divide-y divide-slate-100">
                    <div className="p-2.5 bg-slate-50 text-[10px] text-slate-400 uppercase tracking-wider">
                      Quick Attachments
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAttachItem('kci', 'KCI Certificate')}
                      className="w-full text-left px-4 py-2.5 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 transition flex items-center gap-2 cursor-pointer"
                    >
                      <ShieldCheck size={14} className="text-emerald-600" />
                      <span>KCI Stud Certificate (PDF)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAttachItem('health', 'Health Screening')}
                      className="w-full text-left px-4 py-2.5 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 transition flex items-center gap-2 cursor-pointer"
                    >
                      <FileText size={14} className="text-blue-600" />
                      <span>Genetic / Brucellosis Clearance</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAttachItem('location', 'Kennel GPS Pin')}
                      className="w-full text-left px-4 py-2.5 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 transition flex items-center gap-2 cursor-pointer"
                    >
                      <MapPin size={14} className="text-rose-500" />
                      <span>Share Kennel GPS Location</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full text-left px-4 py-2.5 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 transition flex items-center gap-2 cursor-pointer"
                    >
                      <Paperclip size={14} className="text-purple-600" />
                      <span>Upload Custom File / Photo</span>
                    </button>
                  </div>
                )}

                <form onSubmit={handleSendMessage} className="flex items-center gap-2">
                  <button 
                    type="button" 
                    onClick={() => setShowAttachMenu(!showAttachMenu)}
                    className={`p-2.5 rounded-xl transition-colors cursor-pointer border ${
                      showAttachMenu ? 'bg-emerald-100 text-emerald-800 border-emerald-300' : 'bg-slate-50 text-slate-500 hover:text-emerald-600 hover:bg-slate-100 border-slate-200'
                    }`}
                    title="Add attachment / certificate"
                  >
                    <Plus size={20}/>
                  </button>
                  <input 
                    type="text" 
                    placeholder={`Type reply to ${currentInquiry.name}...`} 
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSendMessage();
                      }
                    }}
                    className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all font-medium text-slate-800" 
                  />
                  <button 
                    type="submit" 
                    className="p-2.5 bg-[#0F2E23] text-white hover:bg-emerald-800 transition-colors rounded-xl shadow-sm cursor-pointer flex items-center justify-center shrink-0"
                    title="Send Message"
                  >
                    <Send size={18}/>
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

const ReviewsModule = ({ user }) => {
  const reviews = [
    { id: 1, client: 'Karthik S.', pet: 'Rocky (Bulldog)', rating: 5, date: 'Sep 01, 2026', comment: 'Excellent breeder! Maximus was healthy and well-behaved. The mating process was smooth and successful.' },
    { id: 2, client: 'Deepa M.', pet: 'Coco (Retriever)', rating: 5, date: 'Aug 28, 2026', comment: 'Highly reliable and professional. They have great facilities and take excellent care of their studs.' },
    { id: 3, client: 'Rohan K.', pet: 'Simba (Spitz)', rating: 4, date: 'Aug 15, 2026', comment: 'Good service, very knowledgeable about genetics and breed standards. Would recommend.' },
    { id: 4, client: 'Nisha R.', pet: 'Bella (Lab)', rating: 5, date: 'Jul 22, 2026', comment: 'Best breeding service in Bangalore! Our Bella had a wonderful litter.' }
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="border-b border-slate-100 pb-4 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-black text-[#0F2E23]">Customer Reviews</h2>
          <p className="text-sm text-slate-500 font-medium">See what pet owners are saying about your breeding services.</p>
        </div>
        <div className="flex items-center gap-4 bg-amber-50 px-4 py-2 rounded-xl border border-amber-100">
          <div className="text-center border-r border-amber-200 pr-4">
            <div className="text-2xl font-black text-amber-600">4.9</div>
            <div className="flex text-amber-500">
              <Star size={10} fill="currentColor" /><Star size={10} fill="currentColor" /><Star size={10} fill="currentColor" /><Star size={10} fill="currentColor" /><Star size={10} fill="currentColor" />
            </div>
          </div>
          <div>
            <div className="text-xs font-bold text-amber-800 uppercase tracking-wider">Overall Rating</div>
            <div className="text-[10px] font-bold text-amber-600">Based on 45 reviews</div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
        {reviews.map((rev) => (
          <div key={rev.id} className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm hover:shadow-md transition-shadow">
            <div className="flex justify-between items-start mb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 font-bold text-sm">
                  {rev.client.charAt(0)}
                </div>
                <div>
                  <h4 className="text-sm font-black text-[#0F2E23]">{rev.client}</h4>
                  <div className="text-[10px] font-bold text-slate-400 mt-0.5">{rev.date}</div>
                </div>
              </div>
              <div className="flex text-amber-400">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} size={14} fill={i < rev.rating ? "currentColor" : "none"} className={i < rev.rating ? "" : "text-slate-200"} />
                ))}
              </div>
            </div>
            
            <div className="mb-3">
              <span className="inline-block bg-slate-50 border border-slate-200 text-slate-600 text-[10px] font-bold px-2 py-1 rounded-md">
                Mated with: <span className="text-[#0F2E23]">{rev.pet}</span>
              </span>
            </div>
            
            <p className="text-sm text-slate-600 leading-relaxed italic">
              "{rev.comment}"
            </p>
          </div>
        ))}
      </div>
    </div>
  );
};

const WalletModule = () => {
  const [balance, setBalance] = useState(() => {
    const saved = safeGetItem('breeder_wallet_balance');
    return saved !== null ? Number(saved) : 12500;
  });
  const [showWithdrawModal, setShowWithdrawModal] = useState(false);
  const initialForm = { bankName: '', accountNumber: '', ifsc: '', amount: '' };
  const [form, setForm] = useState(initialForm);

  const initialTxns = [
    { id: 'BR-098', pet: 'Buddy (Golden Retriever)', date: 'Sep 04, 2026', status: 'Cleared', amount: 8000, isCredit: true },
    { id: 'BR-097', pet: 'Luna (Husky)', date: 'Sep 03, 2026', status: 'Cleared', amount: 10000, isCredit: true },
    { id: 'WD-012', pet: 'Bank Transfer (HDFC Bank)', date: 'Sep 01, 2026', status: 'Processed', amount: 15000, isCredit: false }
  ];

  const [transactions, setTransactions] = useState(() => {
    const saved = safeGetItem('breeder_wallet_txns');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) {}
    }
    return initialTxns;
  });

  const handleWithdraw = (e) => {
    e.preventDefault();
    const withdrawAmt = Number(form.amount);
    if (!withdrawAmt || withdrawAmt <= 0) {
      toast.error('Please enter a valid withdrawal amount.');
      return;
    }
    if (withdrawAmt > balance) {
      toast.error(`Withdrawal amount cannot exceed available balance of ₹${balance.toLocaleString('en-IN')}`);
      return;
    }

    const newBal = balance - withdrawAmt;
    const newTxn = {
      id: 'WD-' + Math.floor(100 + Math.random() * 900),
      pet: `Bank Transfer (${form.bankName || 'HDFC Bank'})`,
      date: 'Today',
      status: 'Processed',
      amount: withdrawAmt,
      isCredit: false
    };
    const updatedTxns = [newTxn, ...transactions];

    setBalance(newBal);
    setTransactions(updatedTxns);
    safeSetItem('breeder_wallet_balance', String(newBal));
    safeSetItem('breeder_wallet_txns', JSON.stringify(updatedTxns));

    toast.success(`Withdrawal of ₹${withdrawAmt.toLocaleString('en-IN')} initiated successfully! Funds will credit within 24 hours.`);
    setForm(initialForm);
    setShowWithdrawModal(false);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="border-b border-slate-100 pb-4">
        <h2 className="text-xl font-black text-[#0F2E23]">Wallet & Payouts</h2>
        <p className="text-sm text-slate-500 font-medium">Track your breeding earnings and payouts.</p>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
        <div className="bg-gradient-to-br from-[#0F2E23] to-[#1a4a3b] rounded-2xl p-6 text-white shadow-lg relative overflow-hidden">
          <div className="absolute -right-4 -top-4 w-32 h-32 bg-white opacity-5 rounded-full blur-2xl"></div>
          <div className="flex items-center gap-2 text-emerald-300 text-xs font-bold uppercase tracking-wider mb-2">
            <IndianRupee size={14} /> Available Balance
          </div>
          <div className="text-4xl font-black mb-4">₹{balance.toLocaleString('en-IN')}</div>
          <button 
            type="button"
            onClick={() => {
              setForm(initialForm);
              setShowWithdrawModal(true);
            }}
            className="w-full bg-white text-[#0F2E23] hover:bg-emerald-50 py-2.5 rounded-xl text-sm font-bold transition-colors shadow-sm cursor-pointer"
          >
            Withdraw Funds
          </button>
        </div>
        
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col justify-center">
          <div className="flex items-center gap-2 text-slate-400 text-xs font-bold uppercase tracking-wider mb-2">
            <Clock size={14} /> Pending Clearance
          </div>
          <div className="text-3xl font-black text-slate-700 mb-1">₹8,000</div>
          <p className="text-xs text-slate-500 font-medium">Funds from recent successful matches will clear on Friday.</p>
        </div>
      </div>
      
      <div>
        <h3 className="text-sm font-black text-slate-700 uppercase tracking-widest mb-4">Recent Mating Earnings & Withdrawals</h3>
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-500 font-bold text-xs uppercase tracking-wider border-b border-slate-200">
              <tr>
                <th className="px-6 py-4">Transaction ID</th>
                <th className="px-6 py-4">Description</th>
                <th className="px-6 py-4">Date</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {transactions.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50 transition-colors">
                  <td className="px-6 py-4 font-bold text-slate-700">{t.id}</td>
                  <td className="px-6 py-4 font-medium text-slate-600">{t.pet}</td>
                  <td className="px-6 py-4 text-slate-500">{t.date}</td>
                  <td className="px-6 py-4">
                    <span className={`px-2.5 py-1 rounded-md text-[10px] font-black uppercase tracking-wider ${
                      t.status === 'Cleared' || t.status === 'Processed' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'
                    }`}>
                      {t.status}
                    </span>
                  </td>
                  <td className={`px-6 py-4 text-right font-black ${t.isCredit ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {t.isCredit ? `+₹${t.amount.toLocaleString('en-IN')}` : `-₹${t.amount.toLocaleString('en-IN')}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showWithdrawModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-md w-full border border-slate-200 shadow-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="flex justify-between items-center px-6 sm:px-8 py-5 border-b border-slate-100 shrink-0 bg-white z-10">
              <h3 className="font-sans font-black text-base sm:text-lg text-[#0F2E23]">Withdraw Funds to Bank</h3>
              <button 
                type="button"
                onClick={() => setShowWithdrawModal(false)} 
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-full hover:bg-slate-100 transition cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="overflow-y-auto px-6 sm:px-8 py-6 flex-1 custom-scrollbar">
              <form onSubmit={handleWithdraw} className="space-y-4 text-xs">
                <div>
                  <label className="font-bold text-slate-700">Bank Name *</label>
                  <input
                    type="text"
                    required
                    value={form.bankName}
                    onChange={(e) => setForm({ ...form, bankName: e.target.value })}
                    placeholder="e.g. HDFC Bank"
                    className="w-full mt-1 border rounded-lg p-2.5 font-bold text-slate-900 bg-slate-50 focus:bg-white focus:outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700">Bank Account Number *</label>
                  <input
                    type="text"
                    required
                    value={form.accountNumber}
                    onChange={(e) => setForm({ ...form, accountNumber: e.target.value.replace(/[^0-9]/g, '') })}
                    placeholder="e.g. 9845001239841"
                    className="w-full mt-1 border rounded-lg p-2.5 font-bold text-slate-900 bg-slate-50 focus:bg-white focus:outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700">IFSC Code *</label>
                  <input
                    type="text"
                    required
                    value={form.ifsc}
                    onChange={(e) => setForm({ ...form, ifsc: e.target.value.toUpperCase() })}
                    placeholder="e.g. HDFC0001234"
                    className="w-full mt-1 border rounded-lg p-2.5 font-bold text-slate-900 uppercase bg-slate-50 focus:bg-white focus:outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700">Withdrawal Amount (₹) *</label>
                  <input
                    type="number"
                    required
                    min="1"
                    max={balance}
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value === '' ? '' : Number(e.target.value) })}
                    placeholder="e.g. 5000"
                    className="w-full mt-1 border rounded-lg p-2.5 font-black text-sm text-[#0F2E23] bg-slate-50 focus:bg-white focus:outline-none focus:border-emerald-600"
                  />
                  <span className="text-[10px] text-slate-400 mt-1 block">Available Balance: ₹{balance.toLocaleString('en-IN')}</span>
                </div>

                <button
                  type="submit"
                  className="w-full bg-[#0F2E23] text-white font-black py-3 rounded-xl uppercase tracking-wider mt-2 cursor-pointer hover:bg-[#164E3D] transition shadow-sm"
                >
                  Confirm Withdrawal
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const ProfileModule = ({ user }) => {
  const [profileData, setProfileData] = useState(() => {
    const saved = safeGetItem('breeder_profile_info');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) {}
    }
    return {
      facilityName: 'Elite Breeds Hub',
      experience: '5+ Years',
      about: 'Premium breeding facility with certified health clearances and genetic testing. We ensure the highest standard of care.',
      phone: user?.mobile || '+91 9845556677',
      email: user?.email || 'elitebreed@joshpetshub.com',
      avatar: user?.avatar || 'https://images.unsplash.com/photo-1633332755192-727a05c4013d?q=80&w=800&auto=format&fit=crop'
    };
  });

  const photoInputRef = useRef(null);

  const handlePhotoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      setProfileData(prev => ({ ...prev, avatar: event.target?.result }));
      toast.success('Profile photo updated! Click "Save Changes" to apply.');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRemovePhoto = () => {
    setProfileData(prev => ({ ...prev, avatar: '' }));
    toast.success('Photo removed. Click "Save Changes" to apply.');
  };

  const handleSaveProfile = (e) => {
    e.preventDefault();
    if (!profileData.facilityName.trim()) {
      toast.error('Facility Name is required.');
      return;
    }
    safeSetItem('breeder_profile_info', JSON.stringify(profileData));
    toast.success('Breeder profile updated successfully!');
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="border-b border-slate-100 pb-4">
        <h2 className="text-xl font-black text-[#0F2E23]">Breeder Profile</h2>
        <p className="text-sm text-slate-500 font-medium">Manage your public breeding provider information.</p>
      </div>
      
      <form onSubmit={handleSaveProfile} className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
        <div className="flex flex-col md:flex-row items-start gap-6">
          <div className="flex flex-col items-center gap-3 shrink-0">
            <div className="w-24 h-24 rounded-full bg-slate-100 border-4 border-white shadow-lg overflow-hidden shrink-0 flex items-center justify-center">
              {profileData.avatar ? (
                <img src={profileData.avatar} alt="Profile" className="w-full h-full object-cover" />
              ) : (
                <PawPrint size={32} className="text-slate-400" />
              )}
            </div>
            <input 
              type="file" 
              ref={photoInputRef}
              onChange={handlePhotoUpload}
              className="hidden" 
              accept="image/*"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="text-[11px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1 rounded-lg transition cursor-pointer"
              >
                {profileData.avatar ? 'Change' : 'Upload'}
              </button>
              {profileData.avatar && (
                <button
                  type="button"
                  onClick={handleRemovePhoto}
                  className="text-[11px] font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 px-2 py-1 rounded-lg transition cursor-pointer"
                  title="Remove Photo"
                >
                  <Trash2 size={12} />
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 w-full">
            <h3 className="text-lg font-black text-[#0F2E23] mb-1">{user?.name || 'Verified Breeder'}</h3>
            <p className="text-sm text-slate-500 font-medium mb-4">{profileData.email} • {profileData.phone}</p>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1 block">Facility Name *</label>
                <input 
                  type="text" 
                  value={profileData.facilityName}
                  onChange={(e) => setProfileData({ ...profileData, facilityName: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500" 
                  required
                />
              </div>
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1 block">Experience</label>
                <input 
                  type="text" 
                  value={profileData.experience}
                  onChange={(e) => setProfileData({ ...profileData, experience: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500" 
                />
              </div>
              <div className="md:col-span-2">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1 block">About Facility</label>
                <textarea 
                  rows="3" 
                  value={profileData.about}
                  onChange={(e) => setProfileData({ ...profileData, about: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 resize-none"
                ></textarea>
              </div>
            </div>
            
            <div className="mt-6 flex justify-end">
              <button 
                type="submit"
                className="bg-[#0F2E23] hover:bg-emerald-800 text-white px-6 py-2.5 rounded-xl text-sm font-bold shadow-sm transition-colors cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
};

const BreedingProviderContent = ({ 
  activeTab, 
  user, 
  subscription, 
  onOpenSubscriptionModal, 
  onOpenPlanDetails 
}) => {
  switch (activeTab) {
    case 'listings': return <ListingsModule user={user} />;
    case 'matches': return <MatchesModule user={user} />;
    case 'messages': return <MessagesModule user={user} />;
    case 'reviews': return (
      <ProviderReviewsView
        serviceCategory="Mating & Breeding"
        title="Customer Reviews"
        subtitle="Verified client ratings, breeding testimonials, and official breeder replies."
        roleTitle="Breeder"
        storageKeyPrefix="breeding"
      />
    );
    case 'wallet': return <ProviderWalletPayoutView serviceCategory="Pet Mating & Breeding" storageKeyPrefix="breeder" initialBalance={38000} escrowAmount={12000} />;
    case 'profile': return (
      <ProviderProfileSection
        serviceCategory="Mating & Breeding"
        subscription={subscription}
        onOpenSubscriptionModal={onOpenSubscriptionModal}
        onOpenPlanDetails={onOpenPlanDetails}
      />
    );
    default: return <ListingsModule user={user} />;
  }
};

const BreedingProviderDashboard = ({ 
  currentProvider, 
  profiles, 
  handleToggleOnline,
  onOpenSubscriptionModal,
  onOpenPlanDetails,
  subscription
}) => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const storedTab = safeGetItem('breedingDashboardTab');
  const activeTabParam = searchParams.get('tab') || storedTab || 'profile';
  const [activeTab, setActiveTab] = useState(activeTabParam);

  useEffect(() => {
    if (activeTabParam && activeTabParam !== activeTab) {
      setActiveTab(activeTabParam);
      safeSetItem('breedingDashboardTab', activeTabParam);
    }
  }, [activeTabParam]);

  const { user } = useSelector(state => state.auth);
  const dispatch = useDispatch();
  const [profileName, setProfileName] = useState(user?.businessName || user?.name || currentProvider?.name || '');
  const [profileAvatar, setProfileAvatar] = useState(user?.avatar || user?.profilePicture || currentProvider?.avatar || '');
  const [isEditingProfile, setIsEditingProfile] = useState(false);

  const [matchCount, setMatchCount] = useState(() => {
    try {
      const enqs = JSON.parse(localStorage.getItem('joshpetshub_mating_enquiries') || '[]');
      return enqs.filter(e => e.status !== 'Declined').length;
    } catch (_) {
      return 0;
    }
  });

  useEffect(() => {
    const handleSyncCount = () => {
      try {
        const enqs = JSON.parse(localStorage.getItem('joshpetshub_mating_enquiries') || '[]');
        setMatchCount(enqs.filter(e => e.status !== 'Declined').length);
      } catch (_) {}
    };
    window.addEventListener('breeding-proposal-created', handleSyncCount);
    window.addEventListener('breeding-proposal-updated', handleSyncCount);
    window.addEventListener('storage', handleSyncCount);
    return () => {
      window.removeEventListener('breeding-proposal-created', handleSyncCount);
      window.removeEventListener('breeding-proposal-updated', handleSyncCount);
      window.removeEventListener('storage', handleSyncCount);
    };
  }, []);

  useEffect(() => {
    if (user) {
      setProfileName(user.businessName || user.name || currentProvider?.name || '');
      setProfileAvatar(user.avatar || user.profilePicture || currentProvider?.avatar || '');
    }
  }, [user, currentProvider]);

  const handleUpdateProfile = async (e) => {
    if (e) e.preventDefault();
    if (!profileName?.trim()) {
      toast.error('Provider name cannot be empty');
      return;
    }
    const phoneToKeep = (user?.mobile || user?.phone || '').trim();
    const result = await dispatch(updateProfile({ 
      name: profileName.trim(), 
      businessName: profileName.trim(),
      avatar: profileAvatar, 
      profilePicture: profileAvatar, 
      mobile: phoneToKeep, 
      phone: phoneToKeep 
    }));
    if (updateProfile.fulfilled.match(result)) {
      toast.success('Profile updated successfully!');
      setIsEditingProfile(false);
      dispatch(fetchProfile());
    } else {
      toast.error('Failed to update profile');
    }
  };

  useEffect(() => {
    if (activeTabParam) {
      setActiveTab(activeTabParam);
      safeSetItem('breedingDashboardTab', activeTabParam);
    }
  }, [activeTabParam]);

  const handleFileChange = (e, setter) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setter(reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  // Mock Stats for new dashboards
  const stats = {
    totalListings: 12,
    availableStock: 3,
    soldOutCount: 45,
    totalOrders: 60,
    revenue: 12500,
    discounts: 500, 
    inquiries: 12,
    rating: currentProvider?.rating || 4.9,
    reviews: currentProvider?.reviewsCount || 100
  };

  const displayAvatar = user?.avatar || user?.profilePicture || currentProvider?.avatar || 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?q=80&w=800&auto=format&fit=crop';
  const displayName = user?.businessName || user?.name || currentProvider?.name || 'Verified Breeder';

  return (
    <div className="min-h-[calc(100vh-104px)] bg-[#FAF9F5] text-slate-900 font-sans selection:bg-[#0F2E23]/20 selection:text-[#0F2E23] flex flex-col lg:flex-row">
      
      {/* LEFT SIDEBAR */}
      <aside className="w-full lg:w-72 shrink-0 bg-white border-r border-slate-200 relative lg:sticky top-0 lg:top-[104px] h-auto lg:h-[calc(100vh-104px)] flex flex-col justify-between overflow-y-auto z-10 shadow-[4px_0_24px_rgba(0,0,0,0.02)]">
        <div className="p-6 pt-6 lg:pt-12 space-y-8">
          
          <div className="flex flex-col items-center text-center space-y-4">
            <div className="w-full px-4">
              {isEditingProfile ? (
                <form onSubmit={handleUpdateProfile} className="flex items-center gap-2 justify-center mt-2">
                  <input
                    type="text"
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    className="w-full text-center text-sm font-black text-[#0F2E23] border-b-2 border-[#ffd000] focus:outline-none bg-transparent"
                    autoFocus
                  />
                  <button type="submit" className="text-emerald-600 hover:text-emerald-700 p-1">
                    <Check size={16} />
                  </button>
                  <button type="button" onClick={() => setIsEditingProfile(false)} className="text-rose-600 hover:text-rose-700 p-1">
                    <X size={16} />
                  </button>
                </form>
              ) : (
                <div className="flex items-center justify-center gap-2 mt-2 group/edit cursor-pointer" onClick={() => setIsEditingProfile(true)}>
                  <h2 className="text-xl font-sans font-black text-[#0F2E23] tracking-tight leading-tight">
                    {profileName || displayName}
                  </h2>
                  <Edit3 size={14} className="text-slate-300 group-hover/edit:text-[#ffd000] transition" />
                </div>
              )}
              <span className="inline-flex mt-2 bg-[#ffd000]/10 text-[#0F2E23] border border-[#ffd000]/30 text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-widest items-center justify-center gap-1 shadow-sm mx-auto">
                <ShieldCheck size={12} className="text-amber-500" /> Verified Breeder
              </span>
            </div>
          </div>

          <nav className="space-y-1.5 pt-4">
            <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-3 px-3">Main Menu</div>
            <ul className="space-y-1">
              {[
                { id: 'profile', label: 'Breeder Profile & Plan', icon: Building },
                { id: 'listings', label: 'Active Studs/Mates', icon: PawPrint },
                { id: 'matches', label: 'Match Requests', icon: Heart },
                { id: 'messages', label: 'Client Inquiries', icon: MessageSquare },
                { id: 'reviews', label: 'Customer Reviews', icon: Star },
                { id: 'wallet', label: 'Wallet & Payouts', icon: IndianRupee }
              ].map(item => ( 
                <li key={item.id}>
                  <button
                    onClick={() => {
                        setActiveTab(item.id);
                        setSearchParams({ tab: item.id });
                        safeSetItem('breedingDashboardTab', item.id);
                    }}
                    className={`w-full flex items-center justify-between px-4 py-3 rounded-2xl transition-all duration-300 group ${
                      activeTab === item.id 
                        ? 'bg-[#0F2E23] text-white shadow-md' 
                        : 'text-slate-500 hover:bg-emerald-50 hover:text-emerald-700'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <item.icon size={18} className={activeTab === item.id ? 'text-amber-400' : 'text-slate-400 group-hover:text-emerald-600'} />
                      <span className="font-bold text-sm tracking-wide">{item.label}</span>
                    </div>
                    {item.id === 'matches' && matchCount > 0 && (
                      <span className="bg-amber-400 text-[#0F2E23] text-[10px] font-black px-2 py-0.5 rounded-full shadow-xs">
                        {matchCount}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <div className="p-6 border-t border-slate-100 bg-slate-50/50 mt-auto">
          <button
            onClick={() => {
              dispatch(logout());
              toast.success('Logged out successfully');
              navigate('/');
            }}
            className="w-full bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 hover:border-rose-300 text-xs font-black uppercase tracking-widest rounded-xl px-4 py-3 flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer"
          >
            <LogOut size={16} /> Logout
          </button>
        </div>
      </aside>

      {/* RIGHT MAIN CONTENT */}
      <main className="flex-1 min-w-0 px-6 lg:px-8 pt-12 pb-10 overflow-x-hidden">
        
        {activeTab !== 'profile' ? (
          <>
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
              <div>
                <h1 className="text-3xl font-sans font-black text-[#0F2E23] tracking-tight">
                  Mating & Breeding Dashboard
                </h1>
                <p className="text-sm text-slate-500 font-medium mt-1">
                  Manage active champion stud listings, pedigree match requests, and breeder profile.
                </p>
              </div>
            </div>

            {/* KPI METRICS */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 sm:gap-5 mb-10">
              <div className="bg-white border border-slate-200 p-5 rounded-2xl hover:border-[#0F2E23]/30 transition duration-300 shadow-sm hover:shadow-md group">
                <div className="flex justify-between items-center mb-4">
                  <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Total Stud Profiles</span>
                  <div className="w-8 h-8 rounded-lg bg-slate-50 text-slate-400 flex items-center justify-center group-hover:scale-110 transition duration-300 border border-slate-100">
                    <PawPrint size={16} />
                  </div>
                </div>
                <div className="text-3xl font-sans font-black text-[#0F2E23] tracking-tight lining-nums tabular-nums mb-1">{stats.totalListings}</div>
                <div className="text-[10px] text-slate-500 font-black uppercase tracking-wider mt-2">All time</div>
              </div>

              <div className="bg-white border border-slate-200 p-5 rounded-2xl hover:border-emerald-500/50 transition duration-300 shadow-sm hover:shadow-md group relative overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-br from-emerald-50/50 to-transparent pointer-events-none"></div>
                <div className="flex justify-between items-center mb-4 relative z-10">
                  <span className="text-[10px] font-black text-emerald-600 uppercase tracking-widest">Available for Mating</span>
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-500 flex items-center justify-center group-hover:scale-110 transition duration-300 border border-emerald-100">
                    <Heart size={16} />
                  </div>
                </div>
                <div className="text-3xl font-sans font-black text-[#0F2E23] tracking-tight lining-nums tabular-nums mb-1 relative z-10">{stats.availableStock}</div>
                <div className="text-[10px] text-emerald-600 font-black uppercase tracking-wider mt-2 relative z-10">Active studs</div>
              </div>

              <div className="bg-white border border-slate-200 p-5 rounded-2xl hover:border-rose-500/50 transition duration-300 shadow-sm hover:shadow-md group relative overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-br from-rose-50/50 to-transparent pointer-events-none"></div>
                <div className="flex justify-between items-center mb-4 relative z-10">
                  <span className="text-[10px] font-black text-rose-600 uppercase tracking-widest">Successful Litters</span>
                  <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-500 flex items-center justify-center group-hover:scale-110 transition duration-300 border border-rose-100">
                    <Award size={16} />
                  </div>
                </div>
                <div className="text-3xl font-sans font-black text-[#0F2E23] tracking-tight lining-nums tabular-nums mb-1 relative z-10">{stats.soldOutCount}</div>
                <div className="text-[10px] text-rose-600 font-black uppercase tracking-wider mt-2 relative z-10">Verified litters</div>
              </div>

              <div className="bg-white border border-slate-200 p-5 rounded-2xl hover:border-[#ffd000]/80 transition duration-300 shadow-sm hover:shadow-md group relative overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-br from-[#ffd000]/10 to-transparent pointer-events-none"></div>
                <div className="flex justify-between items-center mb-4 relative z-10">
                  <span className="text-[10px] font-black text-amber-600 uppercase tracking-widest">Stud Service Revenue</span>
                  <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-500 flex items-center justify-center group-hover:scale-110 transition duration-300 border border-amber-100">
                    <IndianRupee size={16} />
                  </div>
                </div>
                <div className="flex items-end gap-2 mb-1 relative z-10">
                  <div className="text-2xl font-sans font-black text-[#0F2E23] tracking-tight lining-nums tabular-nums">₹{stats.revenue.toLocaleString('en-IN')}</div>
                </div>
                <div className="text-[10px] text-amber-600 font-black uppercase tracking-wider mt-2 relative z-10">
                  {stats.totalOrders} total sessions
                </div>
              </div>

              <div className="bg-white border border-slate-200 p-5 rounded-2xl hover:border-sky-500/50 transition duration-300 shadow-sm hover:shadow-md group relative overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-br from-sky-50/50 to-transparent pointer-events-none"></div>
                <div className="flex justify-between items-center mb-4 relative z-10">
                  <span className="text-[10px] font-black text-sky-600 uppercase tracking-widest">Discounts Given</span>
                  <div className="w-8 h-8 rounded-lg bg-sky-50 text-sky-500 flex items-center justify-center group-hover:scale-110 transition duration-300 border border-sky-100">
                    <Tag size={16} />
                  </div>
                </div>
                <div className="flex items-end gap-2 mb-1 relative z-10">
                  <div className="text-2xl font-sans font-black text-[#0F2E23] tracking-tight lining-nums tabular-nums">₹{stats.discounts.toLocaleString('en-IN')}</div>
                </div>
                <div className="text-[10px] text-sky-600 font-black uppercase tracking-wider mt-2 relative z-10">Total savings offered</div>
              </div>
            </div>
          </>
        ) : null}

        {/* TAB CONTENT */}
        <div className="bg-white rounded-3xl p-8 lg:p-4 lg:p-10 border border-slate-200 min-h-[500px] shadow-sm">
          {activeTab === 'profile' ? (
            <ProviderProfileSection
              serviceCategory="Mating & Breeding"
              subscription={subscription}
              onOpenSubscriptionModal={onOpenSubscriptionModal}
              onOpenPlanDetails={onOpenPlanDetails}
            />
          ) : (
            <BreedingProviderContent 
              activeTab={activeTab} 
              user={user} 
              subscription={subscription}
              onOpenSubscriptionModal={onOpenSubscriptionModal}
              onOpenPlanDetails={onOpenPlanDetails}
            />
          )}
        </div>
      </main>

    </div>
  );
};

export default BreedingProviderDashboard;
