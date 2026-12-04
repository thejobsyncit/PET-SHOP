import React, { useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { Heart, ShoppingBag, Trash2, Share2, Eye } from 'lucide-react';
import { addToCartAPI } from '../../store/slices/cartSlice.js';
import { fetchWishlist, toggleWishlistAPI } from '../../store/slices/wishlistSlice.js';
import { openAuthModal } from '../../store/slices/authSlice.js';
import toast from 'react-hot-toast';

const Wishlist = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { isAuthenticated } = useSelector((state) => state.auth);
  const { items, loading } = useSelector((state) => state.wishlist);
  const cartItems = useSelector((state) => state.cart.items || []);

  useEffect(() => {
    if (!isAuthenticated) {
      window.dispatchEvent(
        new CustomEvent('open-register-modal', {
          detail: { tab: 'user', hideProviderTab: true, source: 'wishlist-page' }
        })
      );
    } else {
      dispatch(fetchWishlist());
    }
  }, [dispatch, isAuthenticated]);

  const handleRemove = async (product) => {
    await dispatch(toggleWishlistAPI({ product, action: 'remove' }));
    toast.success('Removed from wishlist');
  };

  const handleAddToCart = async (product) => {
    const pStock = typeof product.stock === 'number'
      ? Math.max(0, product.stock)
      : (product.stock !== undefined && product.stock !== null && !isNaN(Number(product.stock))
          ? Math.max(0, Number(product.stock))
          : 999);

    if (pStock <= 0) {
      toast.error('This product is out of stock.');
      return;
    }

    const pId = product._id || product.id;
    const existingInCart = cartItems.find(item => {
      const itemId = typeof item?.product === 'object' ? (item.product?._id || item.product?.id) : item?.product;
      return String(itemId) === String(pId);
    });
    const currentInCartQty = existingInCart ? Number(existingInCart.quantity) || 0 : 0;

    if (currentInCartQty >= pStock) {
      toast.error(`Maximum available stock (${pStock} unit${pStock === 1 ? '' : 's'}) already in cart.`);
      return;
    }

    if (product.requiresPrescription || product.requires_prescription) {
      toast('Prescription required! Redirecting to details...', { icon: '📝' });
      const targetSlug = product.slug || product._id || product.id;
      navigate(targetSlug ? `/product/${targetSlug}` : '/shop');
      return;
    }
    try {
      const result = await dispatch(addToCartAPI({ product, quantity: 1 }));
      if (!addToCartAPI.fulfilled.match(result) && result.payload && !String(result.payload).includes('reached')) {
        toast.error(result.payload || 'Could not add to cart.');
      }
    } catch (_) {
      toast.error('Could not add to cart.');
    }
  };

  const handleShareWishlist = () => {
    const shareUrl = window.location.href;
    navigator.clipboard.writeText(shareUrl);
    toast.success('Wishlist link copied to clipboard!');
  };

  if (!isAuthenticated) {
    return (
      <div className="max-w-xl mx-auto my-16 px-6 py-12 bg-white rounded-2xl border border-slate-200 shadow-xl text-center space-y-5 animate-in fade-in duration-200">
        <div className="w-16 h-16 mx-auto bg-amber-50 text-amber-600 rounded-2xl flex items-center justify-center border border-amber-200 shadow-inner">
          <Heart size={32} />
        </div>
        <div>
          <h2 className="text-2xl font-serif font-bold text-primary">Sign in to view your Wishlist</h2>
          <p className="text-sm text-slate-500 mt-2 max-w-md mx-auto">
            Log in or create an account to save your favorite products, sync across all your devices, and get alerts on discounts.
          </p>
        </div>
        <div className="pt-2 flex flex-col sm:flex-row gap-3 justify-center">
          <button
            onClick={() => window.dispatchEvent(new CustomEvent('open-register-modal', { detail: { tab: 'user', hideProviderTab: true, source: 'wishlist-login' } }))}
            className="px-6 py-3 bg-[#0F2E23] text-white font-bold text-xs uppercase tracking-wider rounded-xl shadow-md hover:bg-[#163e30] transition cursor-pointer"
          >
            Log In
          </button>
          <button
            onClick={() => window.dispatchEvent(new CustomEvent('open-register-modal', { detail: { tab: 'user', hideProviderTab: true, source: 'wishlist-signup' } }))}
            className="px-6 py-3 bg-white text-slate-700 font-bold text-xs uppercase tracking-wider rounded-xl border border-slate-300 hover:bg-slate-50 transition cursor-pointer"
          >
            Create Free Account
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 py-10 space-y-12 pb-20">
      
      {/* Title */}
      <div className="flex flex-col sm:flex-row justify-between items-center border-b border-beige pb-6 gap-4">
        <div>
          <span className="text-[10px] uppercase tracking-widest text-accent font-bold">SAVED COLLECTION</span>
          <h1 className="font-serif text-2xl md:text-3xl text-primary font-medium mt-1">
            My Wishlist {items.length > 0 ? `(${items.length})` : ''}
          </h1>
        </div>
        
        {items.length > 0 && (
          <button
            onClick={handleShareWishlist}
            className="px-4 py-2 border border-beige hover:border-primary text-xs font-bold uppercase tracking-widest flex items-center gap-1.5 transition cursor-pointer"
          >
            <Share2 size={14} /> SHARE WISHLIST
          </button>
        )}
      </div>

      {loading && items.length === 0 ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
          {[1, 2, 3, 4].map(idx => (
            <div key={idx} className="bg-white border border-beige h-[380px] animate-pulse"></div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="text-center py-10 lg:py-20 bg-white border border-beige max-w-xl mx-auto space-y-6 shadow-sm">
          <Heart size={48} className="mx-auto text-gray-300 animate-pulse" />
          <div className="space-y-1">
            <h3 className="font-serif text-base font-bold text-primary">Your wishlist is empty</h3>
            <p className="text-xs text-gray-400 max-w-xs mx-auto leading-relaxed">
              Create a personalized collection of premium food, habitats, and trace vitamins you love.
            </p>
          </div>
          <button 
            onClick={() => navigate('/shop')} 
            className="btn-premium py-2 text-xs"
          >
            DISCOVER COLLECTION
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
          {items.map((product) => {
            const pId = String(product._id || product.id || '');

            // 1. Clearly distinguish between Shop Product, Adoption Pet, and Classified Pet
            const isAdoption = Boolean(
              product.itemType === 'adoption' ||
              product.quality !== undefined ||
              pId.startsWith('adopt_') ||
              pId.startsWith('ADOPT-')
            );

            const isPetListing = Boolean(
              !isAdoption && (
                pId.startsWith('LIST-') ||
                product.sellerName ||
                product.parentContact ||
                (product.isPet === true && !product.sku && !product.category && !product.slug) ||
                (product.itemType === 'pet' && !product.sku && !product.category?.toLowerCase()?.includes('food'))
              )
            );

            // An item is a pet ONLY if it's genuinely an adoption or pet listing
            const isPet = isAdoption || isPetListing;

            // Target routing URL:
            // Products -> /product/${product.slug || pId}
            // Adoptions -> /adopt/${pId}
            // Pet Classifieds -> /pets/${pId}
            const targetLink = isPet 
              ? (isAdoption ? `/adopt/${pId}` : `/pets/${pId}`)
              : `/product/${product.slug || pId}`;

            const displayName = product.name || product.title || (isPet ? 'Verified Pet' : 'Product');
            const displayBrand = isPet
              ? (product.breed || (product.petType ? `${product.petType.toUpperCase()}` : (isAdoption ? 'ADOPTION PET' : 'PET LISTING')))
              : (product.brand || (product.petType ? `${product.petType.toUpperCase()}` : ''));
            const productPrice = product.discountPrice ?? product.discount_price ?? product.price ?? product.fee ?? 0;
            const isFree = isPet && Number(productPrice) === 0;

            return (
              <div 
                key={pId}
                className="card-premium relative bg-white flex flex-col justify-between h-full border border-beige shadow-xs hover:shadow-md transition"
              >
                {/* Remove Button */}
                <button
                  onClick={() => handleRemove(product)}
                  className="absolute top-3 right-3 z-10 p-2 bg-white/90 hover:bg-white text-gray-400 hover:text-red-500 rounded-full cursor-pointer shadow-sm border border-beige transition"
                  title="Remove Item"
                >
                  <Trash2 size={14} />
                </button>

                {/* Image */}
                <div 
                  onClick={() => navigate(targetLink)}
                  className="relative aspect-square w-full shrink-0 overflow-hidden bg-white p-2 border-b border-beige cursor-pointer flex items-center justify-center group"
                >
                  <img 
                    src={product.images?.[0] || product.image || 'https://images.unsplash.com/photo-1548199973-03cce0bbc87b?q=80&w=800'} 
                    alt={displayName} 
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = 'https://images.unsplash.com/photo-1548199973-03cce0bbc87b?q=80&w=800';
                    }}
                    className={`w-full h-full group-hover:scale-105 transition duration-300 ${isPet ? 'object-cover rounded-md' : 'object-contain'}`} 
                  />

                  {isPet && (
                    <span className="absolute bottom-2.5 left-2.5 bg-[#0F2E23]/90 text-amber-300 border border-amber-300/30 text-[9px] font-bold px-2 py-0.5 rounded uppercase tracking-wider backdrop-blur-xs">
                      {isAdoption ? 'Adoption' : 'Pet Listing'}
                    </span>
                  )}
                </div>

                {/* Details */}
                <div className="p-4 flex-grow flex flex-col justify-between">
                  <div>
                    <span className="text-[10px] uppercase tracking-widest text-accent font-semibold block truncate">
                      {displayBrand}
                    </span>
                    <h4 
                      onClick={() => navigate(targetLink)}
                      className="font-serif text-xs font-semibold text-primary truncate cursor-pointer hover:text-accent mt-0.5"
                      title={displayName}
                    >
                      {displayName}
                    </h4>
                    <span className="text-xs font-bold text-primary block mt-1">
                      {isFree ? 'Free Adoption / Rehome' : `₹${Number(productPrice).toLocaleString('en-IN')}`}
                    </span>
                  </div>

                  {isPet ? (
                    <button
                      onClick={() => navigate(targetLink)}
                      className="w-full btn-premium py-2 text-[10px] tracking-widest uppercase flex items-center justify-center gap-1.5 mt-4 cursor-pointer"
                    >
                      <Eye size={12} /> VIEW PET DETAILS
                    </button>
                  ) : (
                    <button
                      onClick={() => handleAddToCart(product)}
                      className="w-full btn-premium py-2 text-[10px] tracking-widest uppercase flex items-center justify-center gap-1.5 mt-4 cursor-pointer"
                    >
                      <ShoppingBag size={12} /> ADD TO CART
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

    </div>
  );
};

export default Wishlist;
