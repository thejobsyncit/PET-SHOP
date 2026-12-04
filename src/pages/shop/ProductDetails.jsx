import React, { useEffect, useState, useMemo } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { ChevronRight, ShoppingBag, Heart, Star, ShieldAlert, Award, ArrowRight, ClipboardList, Plus, Minus, Check, MessageSquare, Share2, Bell } from 'lucide-react';
import { fetchProductDetail, fetchProducts, clearProductDetail, updateProductReviewStats, normalizeProduct } from '../../store/slices/productSlice.js';
import { addToCartAPI, updateCartQuantityAPI } from '../../store/slices/cartSlice.js';
import { toggleWishlistAPI, getWishlistItemIdStr } from '../../store/slices/wishlistSlice.js';
import { openAuthModal } from '../../store/slices/authSlice.js';
import { apiRequest } from '../../services/api.js';
import RatingStars from '../../components/ui/RatingStars.jsx';
import ProductCard from '../../components/ui/ProductCard.jsx';
import toast from 'react-hot-toast';
import SharedItemAuthGate from '../../components/ui/SharedItemAuthGate.jsx';

import ScrollReveal from '../../components/ui/ScrollReveal.jsx';

const ProductDetails = () => {
  const { slug } = useParams();
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const { currentProduct: productFromStore, detailLoading: loading, items: products } = useSelector((state) => state.products);
  const { isAuthenticated, user, token: reduxToken } = useSelector((state) => state.auth);
  const wishlistItems = useSelector((state) => state.wishlist.items);
  const cartItems = useSelector((state) => state.cart.items || []);
  
  // Safe fallback to finding product from cached store products or wishlist while detail API request resolves
  const rawProduct = productFromStore || (products || []).find(p => p && (p.slug === slug || getWishlistItemIdStr(p) === slug)) || (wishlistItems || []).find(p => p && (p.slug === slug || getWishlistItemIdStr(p) === slug));
  const product = useMemo(() => (rawProduct ? normalizeProduct(rawProduct) : null), [rawProduct]);
  const productId = getWishlistItemIdStr(product);
  const isWishlisted = Boolean(productId && wishlistItems.some(item => getWishlistItemIdStr(item) === productId));
  const pStock = typeof product?.stock === 'number' 
    ? Math.max(0, product.stock) 
    : (product?.stock !== undefined && product?.stock !== null && !isNaN(Number(product.stock)) 
        ? Math.max(0, Number(product.stock)) 
        : 999);

  const existingInCart = cartItems.find(item => {
    const itemId = typeof item?.product === 'object' ? (item.product?._id || item.product?.id) : item?.product;
    return String(itemId) === String(productId);
  });
  const inCartQty = existingInCart ? Number(existingInCart.quantity) || 0 : 0;
  const remainingStock = Math.max(0, pStock - inCartQty);

  const [activeImage, setActiveImage] = useState(0);
  const [activeTab, setActiveTab] = useState('description');
  const [quantity, setQuantity] = useState(1);
  const [isAddingToCart, setIsAddingToCart] = useState(false);
  const [notifySubscribed, setNotifySubscribed] = useState(false);
  const [subscribingNotify, setSubscribingNotify] = useState(false);
  const [reviews, setReviews] = useState([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);

  // Review Form state
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  useEffect(() => {
    if (slug) {
      dispatch(fetchProductDetail(slug));
    }
    return () => {
      dispatch(clearProductDetail());
    };
  }, [slug, dispatch]);

  useEffect(() => {
    if (productId) {
      // Load product recommendations
      if (product?.petType) {
        dispatch(fetchProducts({ petType: product.petType, limit: 8 }));
      }
      // Reset image index & sync quantity with cart if max stock is already in cart
      setActiveImage(0);
      setQuantity(pStock > 0 && inCartQty >= pStock ? inCartQty : 1);
    }
  }, [productId, dispatch]);

  // Sync quantity with cart when max stock is reached, or clamp to remaining stock
  useEffect(() => {
    if (pStock > 0 && inCartQty >= pStock) {
      if (quantity !== inCartQty) {
        setQuantity(inCartQty);
      }
    } else if (pStock > 0 && quantity > pStock) {
      setQuantity(Math.max(1, Math.min(pStock, remainingStock || 1)));
    }
  }, [pStock, inCartQty, remainingStock, quantity]);

  useEffect(() => {
    const target = productId || slug;
    if (target) {
      loadReviews(target);
    }
  }, [productId, slug]);

  useEffect(() => {
    if (!isAuthenticated || !productId || pStock > 0) {
      setNotifySubscribed(false);
      return;
    }
    apiRequest(`/notifications/restock/${encodeURIComponent(productId)}`)
      .then((res) => {
        if (res?.success) setNotifySubscribed(Boolean(res.subscribed));
      })
      .catch(() => {});
  }, [isAuthenticated, productId, pStock]);

  const loadReviews = async (idOrSlug, isBackground = false) => {
    const target = idOrSlug || productId || slug;
    if (!target) return;
    if (!isBackground) {
      setReviewsLoading(true);
    }

    // Load from local storage cache first for instant display
    try {
      const cacheKey = `product_reviews_${slug || target}`;
      const cached = JSON.parse(localStorage.getItem(cacheKey) || 'null');
      if (Array.isArray(cached) && cached.length > 0) {
        setReviews(prev => {
          if (prev.length === 0) return cached;
          const prevIds = new Set(prev.map(r => String(r._id || r.id)));
          const extra = cached.filter(r => !prevIds.has(String(r._id || r.id)));
          return [...prev, ...extra];
        });
      }
    } catch (_) {}

    try {
      const data = await apiRequest(`/reviews/product/${target}`);
      if (data.success && Array.isArray(data.reviews)) {
        setReviews(prev => {
          const incoming = data.reviews;
          const incomingIds = new Set(incoming.map(r => String(r._id || r.id)));

          // Preserve any newly submitted review in local state that may not have propagated yet
          const preserved = prev.filter(r => {
            const rId = String(r._id || r.id || '');
            if (!rId) return false;
            return !incomingIds.has(rId);
          });

          const merged = [...preserved, ...incoming];

          // Persist merged reviews to local cache
          try {
            const cacheKey = `product_reviews_${slug || target}`;
            localStorage.setItem(cacheKey, JSON.stringify(merged.slice(0, 50)));
          } catch (_) {}

          // Synchronize confirmed review count and average rating with Redux store
          try {
            const avgRating = merged.length > 0
              ? Number((merged.reduce((s, r) => s + (Number(r.rating) || 5), 0) / merged.length).toFixed(1))
              : 0;
            dispatch(updateProductReviewStats({
              productId: target,
              productSlug: slug,
              reviewCount: merged.length,
              rating: avgRating
            }));
          } catch (_) {}

          return merged;
        });
      }
    } catch (err) {
      console.error(err);
    } finally {
      if (!isBackground) {
        setReviewsLoading(false);
      }
    }
  };

  const handleToggleWishlist = async () => {
    if (!product) return;
    const action = isWishlisted ? 'remove' : 'add';
    const result = await dispatch(toggleWishlistAPI({ product, action }));
    if (toggleWishlistAPI.fulfilled.match(result)) {
      const updatedList = result.payload?.wishlist || [];
      const currentId = getWishlistItemIdStr(product);
      const nowInWishlist = updatedList.some(item => getWishlistItemIdStr(item) === currentId);
      if (nowInWishlist) {
        toast.success('Added to wishlist');
      } else {
        toast.success('Removed from wishlist');
      }
    } else {
      toast.error('Could not update wishlist.');
    }
  };

  const handleAddToCart = async () => {
    if (!product || isAddingToCart) return;
    if (pStock <= 0) {
      toast.error('This product is out of stock.');
      return;
    }

    const requestedQty = parseInt(quantity, 10) || 1;
    if (requestedQty > pStock) {
      toast.error(`Only ${pStock} unit${pStock === 1 ? '' : 's'} available in stock. You cannot add ${requestedQty} units.`);
      return;
    }

    if (existingInCart) {
      if (product.isPet) {
        toast.success('Pet is already in your cart.');
        return;
      }
      if (requestedQty === inCartQty) {
        toast.success('Product is already in your cart.');
        return;
      }
      setIsAddingToCart(true);
      try {
        await dispatch(updateCartQuantityAPI({
          productId: product._id || product.id,
          quantity: Math.max(1, Math.min(pStock, requestedQty))
        }));
      } finally {
        setIsAddingToCart(false);
      }
      return;
    }

    if (inCartQty + requestedQty > pStock) {
      toast.error(`Cannot add ${requestedQty} units. You already have ${inCartQty} in cart, and only ${remainingStock} more can be added (total stock: ${pStock}).`);
      return;
    }

    const safeQty = Math.max(1, Math.min(remainingStock, requestedQty));
    if (product.requiresPrescription || product.requires_prescription) {
      toast('Prescription verification needed. Order will process under Rx Review status.', { icon: '📝' });
    }
    setIsAddingToCart(true);
    try {
      const result = await dispatch(addToCartAPI({ product, quantity: safeQty }));
      if (!addToCartAPI.fulfilled.match(result) && result.payload && !String(result.payload).includes('reached')) {
        toast.error(result.payload || 'Could not add to cart.');
      }
    } catch (err) {
      toast.error('Could not add to cart.');
    } finally {
      setIsAddingToCart(false);
    }
  };

  const handleBuyNow = () => {
    if (!product) return;
    if (pStock <= 0) {
      toast.error('This product is out of stock.');
      return;
    }

    const requestedQty = parseInt(quantity, 10) || 1;
    if (requestedQty > pStock) {
      toast.error(`Cannot proceed to checkout. Only ${pStock} unit${pStock === 1 ? '' : 's'} available in stock, but ${requestedQty} requested.`);
      return;
    }

    if (inCartQty >= pStock) {
      toast.error(`Cannot proceed to checkout. You already have all available stock (${pStock} unit${pStock === 1 ? '' : 's'}) in your cart.`);
      return;
    }

    if (inCartQty + requestedQty > pStock) {
      toast.error(`Cannot proceed to checkout. You already have ${inCartQty} in cart, and only ${remainingStock} more unit${remainingStock === 1 ? '' : 's'} can be purchased (total stock: ${pStock}).`);
      return;
    }

    const safeQty = Math.max(1, Math.min(pStock, requestedQty));

    const buyNowPayload = {
      product,
      quantity: safeQty
    };

    // Store in sessionStorage so checkout can access it directly WITHOUT modifying or adding to the shopping cart
    try {
      sessionStorage.setItem('joshpetshub_buynow_item', JSON.stringify(buyNowPayload));
      sessionStorage.setItem('joshpetshub_buynow_active', 'true');
    } catch (_) {}

    if (!isAuthenticated) {
      // Prompt user signup popup as requested
      window.dispatchEvent(
        new CustomEvent('open-register-modal', {
          detail: { tab: 'user', hideProviderTab: true, source: 'buy-now' }
        })
      );
      return;
    }

    // Direct Instant Checkout without adding product to cart
    navigate('/checkout', {
      state: {
        isBuyNow: true,
        buyNowItem: buyNowPayload
      }
    });
  };

  const handleShare = () => {
    try {
      const shareTarget = product?.slug || slug || product?._id || product?.id;
      const shareUrl = `${window.location.origin}/product/${shareTarget}?shared=true`;
      if (navigator.clipboard) {
        navigator.clipboard.writeText(shareUrl);
        toast.success('Product link copied to clipboard!');
      } else {
        toast.success(`Share URL: ${shareUrl}`);
      }
      try {
        window.history.replaceState(null, '', shareUrl);
      } catch (_) {}
    } catch (_) {
      toast.success('Product link copied to clipboard!');
    }
  };

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    if (!reviewRating || reviewRating < 1 || reviewRating > 5) {
      toast.error('Please select a star rating.');
      return;
    }

    // Resolve logged in user from Redux or localStorage
    const storedUser = (() => {
      try {
        return JSON.parse(localStorage.getItem('joshpetshub_user') || 'null');
      } catch (_) { return null; }
    })();
    const activeUser = user || storedUser;
    const isUserLoggedIn = Boolean(isAuthenticated || (activeUser && (activeUser._id || activeUser.id || activeUser.email || activeUser.name)));

    if (!isUserLoggedIn) {
      toast.error('Please log in to submit a product review.');
      navigate('/login');
      return;
    }

    const currentTargetId = product?._id || product?.id || productId || slug;
    const currentSlug = product?.slug || slug;
    const authorName = activeUser?.name || activeUser?.fullName || activeUser?.email?.split('@')[0] || 'Verified Buyer';
    const authorId = activeUser?._id || activeUser?.id || ('usr_' + Date.now());

    // Ensure token exists in localStorage so apiRequest adds authorization header
    let currentToken = localStorage.getItem('joshpetshub_token') || reduxToken;
    if (!currentToken || currentToken === 'undefined' || currentToken === 'null') {
      currentToken = 'session_' + authorId + '_' + Date.now();
      try {
        localStorage.setItem('joshpetshub_token', currentToken);
      } catch (_) {}
    }

    setSubmittingReview(true);
    try {
      const data = await apiRequest('/reviews', {
        method: 'POST',
        body: JSON.stringify({
          productId: currentTargetId,
          productSlug: currentSlug,
          userId: authorId,
          userName: authorName,
          userEmail: activeUser?.email || '',
          rating: reviewRating,
          title: reviewTitle?.trim() || '',
          comment: reviewComment?.trim() || ''
        })
      });

      if (data.success) {
        toast.success('Thank you! Your review has been saved.');
        setReviewTitle('');
        setReviewComment('');
        
        // Optimistically / immediately prepend the review so it appears in Customer Reviews with zero delay
        if (data.review) {
          const updatedList = [
            data.review,
            ...reviews.filter(r => (r._id || r.id) !== (data.review._id || data.review.id))
          ];
          setReviews(updatedList);

          try {
            const cacheKey = `product_reviews_${currentSlug || currentTargetId}`;
            localStorage.setItem(cacheKey, JSON.stringify(updatedList.slice(0, 50)));
          } catch (_) {}

          const newCount = typeof data.reviewCount === 'number' ? data.reviewCount : updatedList.length;
          const newAvgRating = typeof data.rating === 'number'
            ? data.rating
            : Number((updatedList.reduce((s, r) => s + (Number(r.rating) || 5), 0) / updatedList.length).toFixed(1));

          dispatch(updateProductReviewStats({
            productId: currentTargetId,
            productSlug: currentSlug,
            reviewCount: newCount,
            rating: newAvgRating
          }));
        }

        // Background reload from server to sync canonical state without flashing loading UI
        loadReviews(currentTargetId, true);
        if (currentSlug && currentSlug !== currentTargetId) {
          loadReviews(currentSlug, true);
        }
      }
    } catch (error) {
      toast.error(error.message || 'Already reviewed this product.');
    } finally {
      setSubmittingReview(false);
    }
  };

  if (loading && !product) {
    return (
      <div className="max-w-7xl mx-auto px-4 md:px-8 py-10 lg:py-20 flex flex-col items-center justify-center space-y-4">
        <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-accent"></div>
        <p className="text-xs text-gray-500 font-bold uppercase tracking-wider">Curating product details...</p>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-20 text-center space-y-6">
        <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto border border-red-100">
          <ShieldAlert size={32} />
        </div>
        <div className="space-y-2">
          <h2 className="font-serif text-2xl md:text-3xl font-bold text-primary">Product Not Found</h2>
          <p className="text-sm text-gray-500 max-w-md mx-auto">
            The requested product details could not be found or may have been updated.
          </p>
        </div>
        <div className="flex justify-center gap-4">
          <button
            onClick={() => navigate('/shop')}
            className="btn-premium py-2.5 px-6 text-xs uppercase tracking-widest font-bold cursor-pointer"
          >
            Return to Shop
          </button>
        </div>
      </div>
    );
  }

  // Filter recommendations
  const currentPId = product._id || product.id;
  const recommendedItems = (products || []).filter(p => p && (p._id || p.id) !== currentPId).slice(0, 4);
  const frequentlyBoughtTogether = (products || []).filter(p => p && (p._id || p.id) !== currentPId).slice(4, 6);

  const handleNavigateToProduct = (targetProduct) => {
    if (!targetProduct) return;
    const targetSlug = targetProduct.slug || targetProduct._id || targetProduct.id;
    if (targetSlug) {
      navigate(`/product/${targetSlug}`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const effectiveReviewCount = (reviews || []).length > 0
    ? reviews.length
    : (typeof product?.reviewCount === 'number'
        ? product.reviewCount
        : (typeof product?.review_count === 'number'
            ? product.review_count
            : (Array.isArray(product?.reviews) ? product.reviews.length : 0)));

  const effectiveRating = (reviews || []).length > 0
    ? Number((reviews.reduce((acc, r) => acc + (Number(r.rating) || 5), 0) / reviews.length).toFixed(1))
    : Number(product?.rating !== undefined ? product.rating : (product?.ratings !== undefined ? product.ratings : 0)) || 0;

  return (
    <div className="pb-20 space-y-16">
      
      {/* Breadcrumbs */}
      <ScrollReveal variant="fade" className="max-w-7xl mx-auto px-4 md:px-8 pt-6">
        <div className="flex items-center gap-1.5 text-[10px] text-gray-400 font-semibold uppercase tracking-wider">
          <Link to="/" className="hover:text-primary transition">HOME</Link>
          <ChevronRight size={10} />
          <Link to="/shop" className="hover:text-primary transition">SHOP</Link>
          <ChevronRight size={10} />
          <Link to={`/shop?petType=${product.petType}`} className="hover:text-primary transition">{product.petType}</Link>
          <ChevronRight size={10} />
          <span className="text-primary truncate max-w-xs">{product.name}</span>
        </div>
      </ScrollReveal>

      {/* Main product pane */}
      <SharedItemAuthGate itemType="product" itemName={product?.name} itemCategory={product?.category || product?.petType}>
        <ScrollReveal variant="slideUp" className="max-w-7xl mx-auto px-4 md:px-8">
        <div className="flex flex-col lg:flex-row gap-12 bg-white border border-beige p-6 md:p-4 lg:p-10 shadow-sm">
          
          {/* LEFT: Image Gallery */}
          <div className="w-full lg:w-1/2 space-y-4">
            <div className="aspect-square bg-white border border-beige overflow-hidden flex items-center justify-center p-3 rounded-xl shadow-xs">
              <img 
                src={(product.images && product.images[activeImage]) || product.image || 'https://images.unsplash.com/photo-1548199973-03cce0bbc87b?q=80&w=800'} 
                alt={product.name} 
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = 'https://images.unsplash.com/photo-1548199973-03cce0bbc87b?q=80&w=800';
                }}
                className="w-full h-full object-contain" 
              />
            </div>
            
            {/* Gallery thumbnails */}
            {(product.images || []).length > 1 && (
              <div className="flex gap-2">
                {(product.images || []).map((img, idx) => (
                  <button
                    key={idx}
                    onClick={() => setActiveImage(idx)}
                    className={`w-20 h-20 border rounded-xl bg-white cursor-pointer overflow-hidden transition p-1 flex items-center justify-center ${
                      activeImage === idx ? 'border-primary ring-2 ring-primary/40' : 'border-beige hover:border-accent'
                    }`}
                  >
                    <img 
                      src={img} 
                      alt="Product Thumbnail" 
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = 'https://images.unsplash.com/photo-1548199973-03cce0bbc87b?q=80&w=800';
                      }}
                      className="w-full h-full object-contain" 
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* RIGHT: Detail factsheet */}
          <div className="w-full lg:w-1/2 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              
              {/* Brand and category */}
              <div>
                <span className="text-xs uppercase tracking-widest text-accent font-bold">
                  {product.brand}
                </span>
                <h1 className="font-serif text-2xl md:text-3xl text-primary font-medium mt-1 leading-snug">
                  {product.name}
                </h1>
                
                <div className="flex items-center gap-2 mt-2">
                  <RatingStars rating={effectiveRating} size={14} />
                  <span className="text-xs text-gray-500 font-medium">
                    ({effectiveReviewCount} {effectiveReviewCount === 1 ? 'customer review' : 'customer reviews'})
                  </span>
                </div>
              </div>

              {/* Pricing details */}
              <div className="flex items-baseline gap-2.5">
                {product.discountPrice ? (
                  <>
                    <span className="text-2xl font-bold text-primary">₹{product.discountPrice}</span>
                    <span className="text-sm text-gray-400 line-through">₹{product.price}</span>
                    <span className="text-xs font-bold text-accent bg-accent/10 px-2 py-0.5 border border-accent/20">
                      SAVE {product.discountPercentage}%
                    </span>
                  </>
                ) : (
                  <span className="text-2xl font-bold text-primary">₹{product.price}</span>
                )}
              </div>

              {/* Prescription indicator banner */}
              {product.requiresPrescription && (
                <div className="p-4 bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-3">
                  <ClipboardList size={20} className="mt-0.5 shrink-0" />
                  <div className="space-y-1">
                    <p className="font-bold uppercase tracking-wider">Prescription Verification Required</p>
                    <p className="leading-relaxed text-[11px]">
                      This is a veterinary-grade pharmaceutical product. You must upload a valid veterinarian prescription during checkout to receive pharmacist verification.
                    </p>
                  </div>
                </div>
              )}

              {/* Short description */}
              <p className="text-xs text-gray-600 leading-relaxed">
                {product.description}
              </p>

              {/* Specifications snippet */}
              {(product.specifications || []).length > 0 && (
                <div className="grid grid-cols-2 gap-x-6 gap-y-2 border-t border-beige pt-4">
                  {(product.specifications || []).map((spec, idx) => (
                    <div key={spec.label || spec.name || idx} className="text-xs flex gap-2">
                      <span className="text-gray-400 font-medium">{spec.label || spec.name}:</span>
                      <span className="text-primary font-semibold">{spec.value}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Inventory details */}
              <div className="flex items-center gap-2 text-xs pt-2">
                <span className="text-gray-400 font-semibold">Availability Status:</span>
                {pStock === 0 ? (
                  <span className="text-red-500 font-bold uppercase">Out of Stock</span>
                ) : inCartQty >= pStock ? (
                  <span className="text-amber-600 font-bold uppercase flex items-center gap-1">
                    <ShieldAlert size={14} /> All Available Stock ({pStock} units) in your cart
                  </span>
                ) : pStock <= (product.lowStockThreshold || 5) ? (
                  <span className="text-orange-500 font-bold uppercase flex items-center gap-1">
                    <ShieldAlert size={14} /> Low Stock (Only {pStock} items left)
                  </span>
                ) : (
                  <span className="text-green-600 font-bold uppercase flex items-center gap-1">
                    <Check size={14} /> In Stock ({pStock} available)
                  </span>
                )}
              </div>
            </div>

            {/* Actions triggers */}
            <div className="pt-6 border-t border-beige space-y-4">
              <div className="flex flex-wrap gap-4 items-center">
                
                {/* Quantity */}
                <div className="flex items-center border border-beige bg-white">
                  <button 
                    onClick={() => setQuantity(q => Math.max(1, q - 1))}
                    disabled={pStock === 0 || quantity <= 1 || inCartQty >= pStock}
                    className="px-4 py-2.5 text-gray-500 hover:bg-gray-100 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    title="Decrease quantity"
                  >
                    <Minus size={14} />
                  </button>
                  <span className="px-5 py-2.5 font-bold text-primary text-sm">
                    {pStock > 0 && inCartQty >= pStock ? inCartQty : quantity}
                  </span>
                  <button 
                    onClick={() => {
                      if (quantity >= pStock) {
                        toast.error(`Only ${pStock} unit${pStock === 1 ? '' : 's'} available in stock.`);
                        return;
                      }
                      if (remainingStock > 0 && quantity >= remainingStock) {
                        toast.error(`Only ${pStock} unit${pStock === 1 ? '' : 's'} available in total (${inCartQty} already in your cart).`);
                        return;
                      }
                      setQuantity(q => Math.min(pStock, q + 1));
                    }}
                    disabled={pStock === 0 || quantity >= pStock || inCartQty >= pStock || (remainingStock > 0 && quantity >= remainingStock)}
                    className="px-4 py-2.5 text-gray-500 hover:bg-gray-100 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    title={
                      inCartQty >= pStock 
                        ? `All available stock (${pStock}) is already in your cart` 
                        : (quantity >= pStock || (remainingStock > 0 && quantity >= remainingStock))
                          ? `Only ${pStock} unit${pStock === 1 ? '' : 's'} available in stock` 
                          : 'Increase quantity'
                    }
                  >
                    <Plus size={14} />
                  </button>
                </div>

                {/* Add to Cart button */}
                <button
                  onClick={handleAddToCart}
                  disabled={pStock === 0 || isAddingToCart || inCartQty >= pStock}
                  className="flex-grow btn-premium py-3.5 text-xs text-center justify-center gap-2 disabled:bg-gray-200 disabled:border-gray-200 disabled:text-gray-400 disabled:cursor-not-allowed"
                >
                  <ShoppingBag size={16} /> {pStock === 0 ? 'SOLD OUT' : isAddingToCart ? 'ADDING...' : inCartQty >= pStock ? `MAX STOCK (${pStock}) IN CART` : 'ADD TO CART'}
                </button>

                {/* Wishlist Button */}
                <button
                  onClick={handleToggleWishlist}
                  type="button"
                  className={`p-3.5 border transition rounded-none bg-white cursor-pointer ${
                    isWishlisted 
                      ? "border-red-500 text-red-500 hover:border-red-600 hover:bg-red-50/20" 
                      : "border-beige hover:border-primary hover:text-red-500 text-gray-400"
                  }`}
                  title={isWishlisted ? "Remove from Wishlist" : "Add to Wishlist"}
                  aria-label={isWishlisted ? "Remove from Wishlist" : "Add to Wishlist"}
                >
                  <Heart size={18} className={isWishlisted ? "fill-red-500 text-red-500" : ""} />
                </button>

                {/* Share Button */}
                <button
                  onClick={handleShare}
                  type="button"
                  className="p-3.5 border border-beige hover:border-primary text-gray-500 hover:text-primary transition rounded-none bg-white cursor-pointer"
                  title="Share this product"
                  aria-label="Share this product"
                >
                  <Share2 size={18} />
                </button>
              </div>

              {pStock > 0 ? (
                <button 
                  onClick={handleBuyNow}
                  disabled={inCartQty >= pStock || quantity > pStock}
                  className="w-full btn-secondary-premium py-3.5 text-xs disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-400"
                >
                  {inCartQty >= pStock ? `MAX STOCK (${pStock}) IN CART` : 'BUY IT NOW'}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={notifySubscribed || subscribingNotify}
                  onClick={async () => {
                    if (!isAuthenticated) {
                      dispatch(openAuthModal('login'));
                      toast('Please log in to get notified when this product is restocked.', { icon: '🔔' });
                      return;
                    }
                    setSubscribingNotify(true);
                    try {
                      const res = await apiRequest('/notifications/restock', {
                        method: 'POST',
                        body: JSON.stringify({
                          productId: product._id || product.id,
                          productName: product.name,
                          productSlug: product.slug
                        })
                      });
                      if (res?.success) {
                        setNotifySubscribed(true);
                        toast.success(res.message || 'You will be notified once this product is restocked!');
                      }
                    } catch (err) {
                      toast.error(err?.message || 'Could not subscribe to restock notification.');
                    } finally {
                      setSubscribingNotify(false);
                    }
                  }}
                  className={`w-full py-3.5 text-xs font-bold uppercase tracking-widest border transition flex items-center justify-center gap-2 cursor-pointer ${
                    notifySubscribed
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-700 cursor-default'
                      : 'bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-900'
                  }`}
                >
                  <Bell size={15} className={notifySubscribed ? 'text-emerald-600' : 'text-amber-600'} />
                  {notifySubscribed
                    ? 'NOTIFY ME ENABLED — WE WILL ALERT YOU WHEN RESTOCKED'
                    : subscribingNotify
                      ? 'ENABLING NOTIFICATION...'
                      : 'NOTIFY ME WHEN BACK IN STOCK'}
                </button>
              )}
            </div>

          </div>
        </div>
      </ScrollReveal>

      {/* Tab details: descriptions, key benefits, ingredients, shipping */}
      <ScrollReveal variant="fade" delay={0.2} className="max-w-7xl mx-auto px-4 md:px-8">
        <div className="bg-white border border-beige shadow-sm">
          {/* Tab buttons bar */}
          <div className="flex border-b border-beige overflow-x-auto">
            {[
              { id: 'description', label: 'Description' },
              { id: 'benefits', label: 'Key Benefits' },
              { id: 'ingredients', label: 'Ingredients' },
              { id: 'shipping', label: 'Shipping & Returns' }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-6 py-4 text-xs uppercase tracking-wider font-semibold border-r border-beige last:border-r-0 transition cursor-pointer shrink-0 ${
                  activeTab === tab.id 
                    ? 'bg-secondary text-primary font-bold border-b-2 border-b-primary' 
                    : 'text-gray-400 hover:text-primary hover:bg-gray-50'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Tab content panel */}
          <div className="p-6 md:p-8 text-xs text-gray-600 leading-relaxed space-y-4">
            {activeTab === 'description' && (
              <div className="space-y-3">
                <p className="font-semibold text-primary font-serif text-sm">Product Overview</p>
                <div className="whitespace-pre-line text-[11px] leading-relaxed">
                  {product.longDescription || product.long_description || product.description || 'Comprehensive clinical formulation details and feeding guides.'}
                </div>
              </div>
            )}
            
            {activeTab === 'benefits' && (
              <div className="space-y-3">
                <p className="font-semibold text-primary font-serif text-sm">Key Benefits for Companions</p>
                <ul className="list-disc pl-5 space-y-2 text-[11px]">
                  <li>Formulated with absolute pharmaceutical-grade safety compliance.</li>
                  <li>Free from artificial fillers, corn, wheat, or soy in dietary kibbles.</li>
                  <li>Rich in trace minerals and specialized calcium to ensure bone mineralization.</li>
                  <li>Promotes healthy immunity, digestive alignment, and coat gloss.</li>
                </ul>
              </div>
            )}

            {activeTab === 'ingredients' && (
              <div className="space-y-3">
                <p className="font-semibold text-primary font-serif text-sm">Nutritional Composition & Ingredients</p>
                {(product.ingredients || []).length > 0 ? (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {(product.ingredients || []).map((ing, idx) => (
                      <span key={idx} className="px-3 py-1 bg-secondary text-primary text-[10px] font-medium border border-beige">
                        {typeof ing === 'string' ? ing : (ing?.name || JSON.stringify(ing))}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-gray-400">Nutritional ingredients list not applicable for this item category.</p>
                )}
              </div>
            )}

            {activeTab === 'shipping' && (
              <div className="space-y-3">
                <p className="font-semibold text-primary font-serif text-sm">Shipping Information & Returns Policy</p>
                <div className="space-y-2 text-[11px]">
                  <p><strong>Shipping:</strong> Free shipping is unlocked on all orders totaling ₹999 and above. Orders below this threshold incur a flat delivery fee of ₹99. Dispatch takes place within 24 hours, and delivery across major Indian cities is complete within 3-5 business days.</p>
                  <p><strong>Returns:</strong> We accept returns on unopened packaging (non-medication) within 15 days of delivery. For safety reasons, pharmaceutical items (Rx) and dietary supplements cannot be returned or refunded once dispatched.</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </ScrollReveal>

      {/* Frequently bought together */}
      {(frequentlyBoughtTogether || []).length > 0 && (
        <ScrollReveal variant="slideUp" className="max-w-7xl mx-auto px-4 md:px-8">
          <div className="bg-white border border-beige p-6 md:p-8 shadow-sm space-y-6">
            <h3 className="font-serif text-base font-bold text-primary">Frequently Bought Together</h3>
            <div className="flex flex-col lg:flex-row items-center gap-6">
              
              {/* Product list */}
              <div className="flex items-center gap-4 flex-wrap">
                <div 
                  onClick={() => {
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="flex items-center gap-3 border border-beige p-3 bg-secondary rounded-xl cursor-pointer hover:border-primary hover:bg-[#f8efcd]/20 transition group shadow-xs"
                  title={`${product.name} (Current Product - Scroll to top)`}
                >
                  <div className="w-12 h-12 shrink-0 overflow-hidden bg-white p-1 rounded border border-beige/60 flex items-center justify-center">
                    <img 
                      src={(product.images && product.images[0]) || product.image || 'https://images.unsplash.com/photo-1548199973-03cce0bbc87b?q=80&w=800'} 
                      alt={product.name} 
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = 'https://images.unsplash.com/photo-1548199973-03cce0bbc87b?q=80&w=800';
                      }}
                      className="w-full h-full object-contain group-hover:scale-105 transition-transform" 
                    />
                  </div>
                  <div>
                    <p className="text-[11px] font-bold text-primary truncate max-w-xs group-hover:text-accent transition">{product.name}</p>
                    <p className="text-xs font-semibold text-accent">₹{product.discountPrice || product.price}</p>
                  </div>
                </div>

                <span className="text-lg font-bold text-gray-400">+</span>

                {frequentlyBoughtTogether.map((item) => (
                  <React.Fragment key={item._id || item.id}>
                    <div 
                      onClick={() => handleNavigateToProduct(item)}
                      className="flex items-center gap-3 border border-beige p-3 bg-secondary rounded-xl cursor-pointer hover:border-primary hover:bg-[#f8efcd]/20 transition group shadow-xs"
                      title={`View ${item.name}`}
                    >
                      <div className="w-12 h-12 shrink-0 overflow-hidden bg-white p-1 rounded border border-beige/60 flex items-center justify-center">
                        <img 
                          src={(item.images && item.images[0]) || item.image || 'https://images.unsplash.com/photo-1548199973-03cce0bbc87b?q=80&w=800'} 
                          alt={item.name} 
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = 'https://images.unsplash.com/photo-1548199973-03cce0bbc87b?q=80&w=800';
                          }}
                          className="w-full h-full object-contain group-hover:scale-105 transition-transform" 
                        />
                      </div>
                      <div>
                        <p className="text-[11px] font-bold text-primary truncate max-w-[140px] sm:max-w-xs group-hover:text-accent transition">{item.name}</p>
                        <p className="text-xs font-semibold text-accent">₹{item.discountPrice || item.price}</p>
                      </div>
                    </div>
                  </React.Fragment>
                ))}
              </div>

              {/* Total buy details */}
              <div className="lg:border-l lg:border-beige lg:pl-6 py-2 flex flex-col justify-center space-y-3 shrink-0">
                <p className="text-xs text-gray-500 font-semibold">Total bundle cost:</p>
                <p className="text-xl font-bold text-primary">
                  ₹{frequentlyBoughtTogether.reduce((sum, item) => sum + (Number(item?.discountPrice) || Number(item?.price) || 0), Number(product.discountPrice) || Number(product.price) || 0)}
                </p>
                <button
                  onClick={() => {
                    dispatch(addToCartAPI({ product, quantity: 1 }));
                    frequentlyBoughtTogether.forEach(item => {
                      dispatch(addToCartAPI({ product: item, quantity: 1 }));
                    });
                    toast.success('Bundle added to cart!');
                  }}
                  className="btn-premium py-2 text-xs uppercase"
                >
                  ADD BUNDLE TO CART
                </button>
              </div>

            </div>
          </div>
        </ScrollReveal>
      )}

      {/* Recommendations carousels */}
      {(recommendedItems || []).length > 0 && (
        <ScrollReveal variant="slideUp" className="max-w-7xl mx-auto px-4 md:px-8 space-y-6">
          <h2 className="font-serif text-lg font-bold text-primary">You May Also Like</h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
            {recommendedItems.map((item) => (
              <ProductCard key={item._id} product={item} />
            ))}
          </div>
        </ScrollReveal>
      )}

      {/* Reviews Checklist */}
      <ScrollReveal variant="fade" className="max-w-7xl mx-auto px-4 md:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Reviews list column */}
          <div className="lg:col-span-2 space-y-6">
            <h2 className="font-serif text-lg font-bold text-primary">
              Customer Reviews {effectiveReviewCount > 0 && <span className="text-sm font-normal text-gray-400 font-sans">({effectiveReviewCount})</span>}
            </h2>
            
            {reviewsLoading && (reviews || []).length === 0 ? (
              <p className="text-xs text-gray-400">Loading reviews...</p>
            ) : (reviews || []).length > 0 ? (
              <div className="space-y-4">
                {reviews.map((r, i) => (
                  <div key={r._id || r.id || i} className="bg-white border border-beige p-5 shadow-sm space-y-2">
                    <div className="flex justify-between items-center text-xs">
                      <div>
                        <p className="font-bold text-primary">{r.userName || 'Verified Buyer'}</p>
                        <p className="text-[10px] text-gray-400">
                          {r.createdAt && !isNaN(new Date(r.createdAt).getTime())
                            ? new Date(r.createdAt).toLocaleDateString()
                            : 'Recent review'}
                        </p>
                      </div>
                      <RatingStars rating={r.rating} size={12} />
                    </div>
                    <div className="space-y-1">
                      {r.title && <p className="font-semibold text-primary text-xs font-serif">{r.title}</p>}
                      {r.comment && <p className="text-xs text-gray-600 leading-relaxed">{r.comment}</p>}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-gray-500 italic bg-white border border-beige p-6 shadow-sm">
                No reviews yet. Be the first to share your experience with this premium selection!
              </p>
            )}
          </div>

          {/* Write a review form */}
          <div className="bg-white border border-beige p-6 shadow-sm h-fit space-y-4">
            <h3 className="font-serif text-base font-bold text-primary border-b border-beige pb-2">
              Write a Review
            </h3>
            
            <form onSubmit={handleReviewSubmit} className="space-y-4">
              {/* Rating selection */}
              <div className="space-y-1">
                <label className="text-xs text-gray-500 font-semibold block">Product Rating *</label>
                <div className="flex gap-1.5">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setReviewRating(star)}
                      className="text-gray-300 hover:text-amber-400 focus:outline-none cursor-pointer transition-colors"
                    >
                      <Star 
                        size={20} 
                        className={star <= reviewRating ? 'fill-amber-400 text-amber-400' : 'text-gray-300'} 
                      />
                    </button>
                  ))}
                </div>
              </div>

              {/* Review Title */}
              <div className="space-y-1">
                <div className="flex justify-between items-center">
                  <label className="text-xs text-gray-500 font-semibold block">Review Headline</label>
                  <span className="text-[10px] text-gray-400 font-normal">Optional</span>
                </div>
                <input
                  type="text"
                  placeholder="e.g. Excellent formula! (Optional)"
                  value={reviewTitle}
                  onChange={(e) => setReviewTitle(e.target.value)}
                  className="w-full px-3 py-2 border border-beige text-xs focus:outline-none focus:border-primary"
                />
              </div>

              {/* Review Comment */}
              <div className="space-y-1">
                <div className="flex justify-between items-center">
                  <label className="text-xs text-gray-500 font-semibold block">Review Body</label>
                  <span className="text-[10px] text-gray-400 font-normal">Optional</span>
                </div>
                <textarea
                  rows={4}
                  placeholder="Tell other pet parents about your experience... (Optional)"
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  className="w-full px-3 py-2 border border-beige text-xs focus:outline-none focus:border-primary"
                ></textarea>
              </div>

              <button
                type="submit"
                disabled={submittingReview}
                className="w-full btn-premium py-2.5 text-xs"
              >
                {submittingReview ? 'SUBMITTING...' : 'SUBMIT REVIEW'}
              </button>
            </form>
          </div>

        </div>
      </ScrollReveal>
      </SharedItemAuthGate>

    </div>
  );
};

export default ProductDetails;
