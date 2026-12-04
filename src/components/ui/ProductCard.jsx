import React, { useState, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { Heart, ShoppingBag, Eye, ShieldAlert, Check, X, ClipboardList, Minus, Plus, Share2 } from 'lucide-react';
import { addToCartAPI, updateCartQuantityAPI, removeFromCartAPI } from '../../store/slices/cartSlice.js';
import { toggleWishlistAPI, getWishlistItemIdStr } from '../../store/slices/wishlistSlice.js';
import { openAuthModal } from '../../store/slices/authSlice.js';
import RatingStars from './RatingStars.jsx';
import toast from 'react-hot-toast';

const ProductCard = ({ product }) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [hovered, setHovered] = useState(false);
  const [quickViewOpen, setQuickViewOpen] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [isAdding, setIsAdding] = useState(false);
  
  const { isAuthenticated } = useSelector((state) => state.auth);
  const wishlistItems = useSelector((state) => state.wishlist.items);
  const cartItems = useSelector((state) => state.cart.items || []);
  const productId = getWishlistItemIdStr(product);
  const isWishlisted = Boolean(productId && wishlistItems.some(item => getWishlistItemIdStr(item) === productId));
  const inCartItem = useMemo(() => {
    return cartItems.find(item => {
      const itemId = typeof item?.product === 'object' ? (item.product?._id || item.product?.id) : item?.product;
      return String(itemId) === String(productId);
    });
  }, [cartItems, productId]);
  const pStock = typeof product.stock === 'number'
    ? Math.max(0, product.stock)
    : (product.stock !== undefined && product.stock !== null && !isNaN(Number(product.stock))
        ? Math.max(0, Number(product.stock))
        : 999);
  const displayReviewCount = typeof product.reviewCount === 'number'
    ? product.reviewCount
    : (typeof product.review_count === 'number'
        ? product.review_count
        : (typeof product.numReviews === 'number'
            ? product.numReviews
            : (Array.isArray(product.reviews) ? product.reviews.length : 0)));
  const displayRating = Number(product.rating !== undefined ? product.rating : (product.ratings !== undefined ? product.ratings : 0)) || 0;

  const handleToggleWishlist = async (e) => {
    e.stopPropagation();
    if (!product) return;
    const action = isWishlisted ? 'remove' : 'add';
    const result = await dispatch(toggleWishlistAPI({ product, action }));
    if (toggleWishlistAPI.fulfilled.match(result)) {
      const updatedList = result.payload?.wishlist || [];
      const nowInWishlist = updatedList.some(item => getWishlistItemIdStr(item) === productId);
      if (nowInWishlist) {
        toast.success('Added to wishlist');
      } else {
        toast.success('Removed from wishlist');
      }
    } else {
      toast.error('Could not update wishlist.');
    }
  };

  const handleShare = (e) => {
    e.stopPropagation();
    try {
      const targetSlug = product.slug || product._id || product.id;
      const shareUrl = `${window.location.origin}/product/${targetSlug}?shared=true`;
      if (navigator.clipboard) {
        navigator.clipboard.writeText(shareUrl);
        toast.success('Product link copied to clipboard!');
      } else {
        toast.success(`Share URL: ${shareUrl}`);
      }
    } catch (_) {
      toast.success('Product link copied to clipboard!');
    }
  };

  const handleQuickAdd = async (e) => {
    e.stopPropagation();
    if (pStock === 0 || isAdding) return;
    
    if (product.requiresPrescription || product.requires_prescription) {
      toast('Prescription required! Redirecting to detail page...', { icon: '📝' });
      const targetSlug = product.slug || product._id || product.id;
      navigate(`/product/${targetSlug}`);
      return;
    }

    const existingInCart = cartItems.find(item => {
      const itemId = typeof item?.product === 'object' ? (item.product?._id || item.product?.id) : item?.product;
      return String(itemId) === String(productId);
    });

    if (existingInCart) {
      toast.success(product.isPet ? 'Pet is already in your cart.' : 'Product is already in your cart.');
      return;
    }

    const currentInCartQty = existingInCart ? Number(existingInCart.quantity) || 0 : 0;

    if (currentInCartQty >= pStock) {
      toast.error(`Maximum available stock (${pStock} unit${pStock === 1 ? '' : 's'}) already in cart.`);
      return;
    }

    setIsAdding(true);
    try {
      const result = await dispatch(addToCartAPI({ product, quantity: 1 }));
      if (!addToCartAPI.fulfilled.match(result) && result.payload && !String(result.payload).includes('reached')) {
        toast.error(result.payload || 'Could not add to cart.');
      }
    } catch (_) {
      toast.error('Could not add to cart.');
    } finally {
      setIsAdding(false);
    }
  };

  const handleCardClick = () => {
    const targetSlug = product.slug || product._id || product.id;
    navigate(`/product/${targetSlug}`);
  };

  const handleOpenQuickView = (e) => {
    e.stopPropagation();
    setQuantity(1);
    setQuickViewOpen(true);
  };

  const handleQuickViewAddToCart = async () => {
    if (isAdding) return;
    if (product.requiresPrescription || product.requires_prescription) {
      setQuickViewOpen(false);
      toast('Prescription required! Redirecting to detail page...', { icon: '📝' });
      const targetSlug = product.slug || product._id || product.id;
      navigate(`/product/${targetSlug}`);
      return;
    }

    const requestedQty = parseInt(quantity, 10) || 1;
    if (requestedQty > pStock) {
      toast.error(`Only ${pStock} unit${pStock === 1 ? '' : 's'} available in stock. You cannot add ${requestedQty} units.`);
      return;
    }

    const existingInCart = cartItems.find(item => {
      const itemId = typeof item?.product === 'object' ? (item.product?._id || item.product?.id) : item?.product;
      return String(itemId) === String(productId);
    });

    if (existingInCart) {
      const currentQty = Number(existingInCart.quantity) || 0;
      const newTotalQty = Math.min(pStock, currentQty + requestedQty);
      await dispatch(updateCartQuantityAPI({ productId, quantity: newTotalQty }));
      toast.success(`Updated cart quantity to ${newTotalQty}!`);
      setQuickViewOpen(false);
      return;
    }

    setQuickViewOpen(false);
    setIsAdding(true);
    try {
      const result = await dispatch(addToCartAPI({ product, quantity: requestedQty }));
      if (!addToCartAPI.fulfilled.match(result) && result.payload && !String(result.payload).includes('reached')) {
        toast.error(result.payload || 'Could not add to cart.');
      }
    } catch (_) {
      toast.error('Could not add to cart.');
    } finally {
      setIsAdding(false);
    }
  };

  const discountPrice = product.discountPrice ?? product.discount_price;
  const price = product.price;

  return (
    <>
      <div 
        onClick={handleCardClick}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        className="card-premium group relative flex flex-col h-full cursor-pointer bg-white/95 backdrop-blur-xl"
      >
        {/* Badges Overlay */}
        <div className="absolute top-4 left-4 z-10 flex flex-col gap-2">
          {product.isBestSeller && (
            <span className="px-3 py-1.5 bg-primary/90 text-white text-[9px] font-black tracking-widest uppercase rounded-full shadow-lg backdrop-blur-md border border-white/20">
              Bestseller
            </span>
          )}
          {product.discountPercentage > 0 && (
            <span className="px-3 py-1.5 bg-amber-400/90 text-primary text-[9px] font-black tracking-widest uppercase rounded-full shadow-lg backdrop-blur-md border border-white/40">
              Save {product.discountPercentage}%
            </span>
          )}
          {product.requiresPrescription && (
            <span className="px-3 py-1.5 bg-red-600/90 text-white text-[9px] font-black tracking-widest uppercase flex items-center gap-1.5 rounded-full shadow-lg backdrop-blur-md border border-white/20">
              <ClipboardList size={10} /> Rx Required
            </span>
          )}
          {product.stock === 0 && (
            <span className="px-3 py-1.5 bg-gray-600/90 text-white text-[9px] font-black tracking-widest uppercase rounded-full shadow-lg backdrop-blur-md border border-white/20">
              Sold Out
            </span>
          )}
          {product.stock > 0 && product.stock <= product.lowStockThreshold && (
            <span className="px-3 py-1.5 bg-orange-500/90 text-white text-[9px] font-black tracking-widest uppercase flex items-center gap-1.5 rounded-full shadow-lg backdrop-blur-md border border-white/20">
              <ShieldAlert size={10} /> Low Stock
            </span>
          )}
        </div>

        {/* Wishlist Heart */}
        <button
          onClick={handleToggleWishlist}
          type="button"
          title={isWishlisted ? "Remove from Wishlist" : "Add to Wishlist"}
          aria-label={isWishlisted ? "Remove from Wishlist" : "Add to Wishlist"}
          className={`absolute top-4 right-4 z-20 p-2.5 bg-white/80 backdrop-blur-md border shadow-sm hover:scale-110 transition-all duration-300 rounded-full cursor-pointer ${
            isWishlisted ? "border-red-200 text-red-500 hover:bg-red-50" : "border-white hover:bg-white hover:text-red-500 text-gray-400"
          }`}
        >
          <Heart size={16} className={isWishlisted ? "fill-red-500 text-red-500" : ""} />
        </button>

        {/* Share Button */}
        <button
          onClick={handleShare}
          type="button"
          title="Share Product"
          aria-label="Share Product"
          className="absolute top-16 right-4 z-20 p-2.5 bg-white/80 backdrop-blur-md border border-white hover:border-primary text-gray-400 hover:text-primary shadow-sm hover:scale-110 transition-all duration-300 rounded-full cursor-pointer"
        >
          <Share2 size={16} />
        </button>

        {/* Image Display */}
        <div className="relative aspect-square overflow-hidden bg-white p-2">
          <img
            src={(hovered && product.images?.[1]) ? product.images[1] : (product.images?.[0] || product.image || 'https://images.unsplash.com/photo-1548199973-03cce0bbc87b?q=80&w=800')}
            alt={product.name}
            loading="lazy"
            decoding="async"
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = 'https://images.unsplash.com/photo-1548199973-03cce0bbc87b?q=80&w=800';
            }}
            className="w-full h-full object-contain transition-all duration-700 ease-out group-hover:scale-105"
          />

          {/* Quick Buttons Hover Overlay */}
          <div className="absolute inset-0 bg-primary/30 backdrop-blur-sm opacity-0 group-hover:opacity-100 transition-all duration-500 flex items-center justify-center gap-4">
            <button
              onClick={handleOpenQuickView}
              className="p-3.5 bg-white/90 text-primary hover:bg-white hover:scale-110 transition-all duration-300 rounded-full shadow-[0_8px_30px_rgb(0,0,0,0.12)] transform translate-y-8 group-hover:translate-y-0 cursor-pointer"
              title="Quick View"
            >
              <Eye size={20} />
            </button>
            <button
              onClick={handleQuickAdd}
              disabled={product.stock === 0 || isAdding}
              className={`p-3.5 rounded-full shadow-[0_8px_30px_rgb(0,0,0,0.12)] transition-all duration-300 transform translate-y-8 group-hover:translate-y-0 cursor-pointer hover:scale-110 ${
                (product.stock === 0 || isAdding)
                  ? 'bg-gray-200/90 text-gray-400 cursor-not-allowed' 
                  : 'bg-primary/95 text-white hover:bg-primary'
              }`}
              title="Add to Cart"
            >
              <ShoppingBag size={20} />
            </button>
          </div>
        </div>

        {/* Product Details Section */}
        <div className="p-6 flex-grow flex flex-col justify-between bg-white z-10 relative">
          <div className="absolute top-0 left-6 right-6 h-px bg-gradient-to-r from-transparent via-gray-200 to-transparent"></div>
          
          <div className="space-y-2 mt-2">
            <span className="text-[10px] uppercase tracking-[0.25em] text-accent font-black block">
              {product.brand}
            </span>
            <h3 
              title={product.name}
              className="font-serif text-base md:text-lg text-primary font-bold truncate md:line-clamp-2 md:whitespace-normal min-h-0 md:min-h-[48px] leading-tight group-hover:text-accent transition duration-300"
            >
              {product.name}
            </h3>
            
            {/* Reviews display */}
            <div className="flex items-center gap-2 pt-1">
              <RatingStars rating={displayRating} size={14} />
              <span className="text-xs text-gray-400 font-medium tracking-wide">
                ({displayReviewCount} {displayReviewCount === 1 ? 'Review' : 'Reviews'})
              </span>
            </div>
          </div>

          <div className="flex justify-between items-center gap-2 pt-4 mt-3 border-t border-gray-100">
            <div className="flex flex-col min-w-0">
              {discountPrice ? (
                <div className="flex items-baseline gap-2 flex-wrap">
                  <span className="text-lg sm:text-xl font-black text-primary tracking-tight">₹{discountPrice}</span>
                  <span className="text-xs sm:text-sm text-gray-400 line-through font-medium">₹{price}</span>
                </div>
              ) : (
                <span className="text-lg sm:text-xl font-black text-primary tracking-tight">₹{price}</span>
              )}
            </div>
            <span className={`inline-flex items-center text-[9px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full shrink-0 border ${
              product.petType === 'pharmacy' 
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200/80' 
                : 'bg-stone-100 text-stone-700 border-stone-200/80'
            }`}>
              {product.petType === 'dogs' ? 'Dogs' :
               product.petType === 'birds' ? 'Birds' :
               product.petType === 'reptiles' ? 'Reptiles' :
               product.petType === 'fish' ? 'Aquatics' : 'Pharmacy'}
            </span>
          </div>

          {/* Add to Cart Button / Quantity Counter */}
          <div className="pt-3 mt-3 border-t border-gray-100" onClick={(e) => e.stopPropagation()}>
            {inCartItem ? (
              <div className="flex items-center justify-between border-2 border-primary rounded-xl overflow-hidden bg-primary/5 p-0.5">
                <button
                  type="button"
                  onClick={async (e) => {
                    e.stopPropagation();
                    if (inCartItem.quantity <= 1) {
                      await dispatch(removeFromCartAPI(productId));
                      toast.success('Removed from cart');
                    } else {
                      await dispatch(updateCartQuantityAPI({ productId, quantity: inCartItem.quantity - 1 }));
                    }
                  }}
                  className="w-10 h-8 flex items-center justify-center text-primary hover:bg-primary hover:text-white transition rounded-lg font-bold cursor-pointer"
                  title="Decrease quantity"
                >
                  <Minus size={14} />
                </button>
                <span className="font-extrabold text-xs text-primary px-3">
                  {inCartItem.quantity} in cart
                </span>
                <button
                  type="button"
                  onClick={async (e) => {
                    e.stopPropagation();
                    if (inCartItem.quantity >= pStock) {
                      toast.error(`Only ${pStock} unit${pStock === 1 ? '' : 's'} available in stock.`);
                      return;
                    }
                    await dispatch(updateCartQuantityAPI({ productId, quantity: inCartItem.quantity + 1 }));
                  }}
                  disabled={inCartItem.quantity >= pStock}
                  className="w-10 h-8 flex items-center justify-center text-primary hover:bg-primary hover:text-white transition rounded-lg font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  title="Increase quantity"
                >
                  <Plus size={14} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleQuickAdd}
                disabled={product.stock === 0 || isAdding}
                className="w-full py-2 px-3 bg-primary hover:bg-primary/90 text-white text-xs font-bold uppercase tracking-wider rounded-xl transition shadow-xs flex items-center justify-center gap-2 cursor-pointer disabled:bg-gray-200 disabled:text-gray-400 disabled:cursor-not-allowed active:scale-98"
              >
                <ShoppingBag size={14} />
                <span>{isAdding ? 'Adding...' : product.stock === 0 ? 'Out of Stock' : 'Add to Cart'}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* QUICK VIEW MODAL */}
      {quickViewOpen && (
        <div className="fixed inset-0 z-[100] overflow-y-auto bg-primary/60 backdrop-blur-xs p-2 sm:p-4 flex flex-col items-center justify-start sm:justify-center animate-in fade-in duration-200">
          <div onClick={() => setQuickViewOpen(false)} className="fixed inset-0 bg-transparent"></div>
          
          <div className="relative bg-secondary w-full max-w-3xl border border-beige shadow-2xl flex flex-col md:flex-row min-h-0 max-h-[88vh] overflow-y-auto md:overflow-hidden my-auto z-10">
            <button 
              onClick={() => setQuickViewOpen(false)}
              className="absolute top-3 right-3 p-1 bg-white border border-beige hover:bg-gray-100 rounded-full z-20 cursor-pointer shadow-sm"
            >
              <X size={16} className="text-primary" />
            </button>

            {/* Left Image Pane */}
            <div className="w-full md:w-1/2 aspect-square overflow-hidden shrink-0 bg-white border-r border-beige p-4 flex items-center justify-center">
              <img 
                src={product.images?.[0] || product.image || 'https://images.unsplash.com/photo-1548199973-03cce0bbc87b?q=80&w=800'} 
                alt={product.name} 
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = 'https://images.unsplash.com/photo-1548199973-03cce0bbc87b?q=80&w=800';
                }}
                className="w-full h-full object-contain" 
              />
            </div>

            {/* Right Information Pane */}
            <div className="w-full md:w-1/2 p-6 flex flex-col justify-between">
              <div>
                <span className="text-xs uppercase tracking-widest text-accent font-semibold">
                  {product.brand}
                </span>
                <h2 className="font-serif text-lg text-primary font-medium mt-1 mb-2">
                  {product.name}
                </h2>
                
                <div className="flex items-center gap-2 mb-4">
                  <RatingStars rating={displayRating} size={14} />
                  <span className="text-xs text-gray-500 font-medium">
                    ({displayReviewCount} {displayReviewCount === 1 ? 'customer review' : 'customer reviews'})
                  </span>
                </div>

                <div className="flex items-baseline gap-2 mb-4">
                  {discountPrice ? (
                    <>
                      <span className="text-xl font-bold text-primary">₹{discountPrice}</span>
                      <span className="text-sm text-gray-400 line-through">₹{price}</span>
                      <span className="text-xs text-red-600 font-bold">({product.discountPercentage}% OFF)</span>
                    </>
                  ) : (
                    <span className="text-xl font-bold text-primary">₹{price}</span>
                  )}
                </div>

                <p className="text-xs text-gray-600 leading-relaxed mb-4 line-clamp-4">
                  {product.description}
                </p>

                {/* Stock status indicator */}
                <div className="flex items-center gap-1.5 text-xs font-semibold mb-4">
                  <span className="text-gray-400">Stock Status:</span>
                  {product.stock === 0 ? (
                    <span className="text-red-500 uppercase">Out of stock</span>
                  ) : (
                    <span className="text-green-600 uppercase flex items-center gap-1">
                      <Check size={14} /> {product.stock} items left
                    </span>
                  )}
                </div>

                {product.requiresPrescription && (
                  <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs mb-4 flex items-start gap-2">
                    <ClipboardList size={16} className="mt-0.5 shrink-0" />
                    <div>
                      <p className="font-bold">Prescription Required</p>
                      <p className="text-[10px]">Veterinary verification is mandatory for this purchase.</p>
                    </div>
                  </div>
                )}
              </div>

              {/* Add to Cart Actions */}
              <div className="pt-4 border-t border-beige flex gap-3 items-center">
                <div className="flex items-center border border-beige">
                  <button 
                    onClick={() => setQuantity(q => Math.max(1, q - 1))}
                    disabled={pStock === 0 || quantity <= 1}
                    className="px-3 py-2 text-gray-500 hover:bg-gray-100 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    title="Decrease quantity"
                  >
                    <Minus size={14} />
                  </button>
                  <span className="px-4 py-2 font-semibold text-primary text-sm">
                    {quantity}
                  </span>
                  <button 
                    onClick={() => {
                      if (quantity >= pStock) {
                        toast.error(`Only ${pStock} unit${pStock === 1 ? '' : 's'} available in stock.`);
                        return;
                      }
                      setQuantity(q => Math.min(pStock, q + 1));
                    }}
                    disabled={pStock === 0 || quantity >= pStock}
                    className="px-3 py-2 text-gray-500 hover:bg-gray-100 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    title={quantity >= pStock ? `Only ${pStock} unit${pStock === 1 ? '' : 's'} available in stock` : 'Increase quantity'}
                  >
                    <Plus size={14} />
                  </button>
                </div>

                <button
                  onClick={handleQuickViewAddToCart}
                  disabled={pStock === 0 || isAdding}
                  className="flex-grow btn-premium py-2.5 text-xs text-center justify-center gap-2 disabled:bg-gray-200 disabled:text-gray-400 disabled:cursor-not-allowed"
                >
                  <ShoppingBag size={16} /> {isAdding ? 'ADDING...' : 'ADD TO CART'}
                </button>

                <button
                  onClick={handleShare}
                  type="button"
                  className="p-2.5 border border-beige hover:border-primary text-gray-500 hover:text-primary transition rounded-none bg-white cursor-pointer"
                  title="Share this product"
                  aria-label="Share this product"
                >
                  <Share2 size={16} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default ProductCard;
