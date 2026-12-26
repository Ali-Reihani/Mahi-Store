import { createRouter, createWebHistory } from 'vue-router'
import MainLayout from '../layouts/MainLayout.vue'
import AuthLayout from '../layouts/AuthLayout.vue'
import AdminLayout from '../layouts/AdminLayout.vue'
import HomePage from '../pages/HomePage.vue'
import ProductsPage from '../pages/ProductsPage.vue'
import ProductDetailPage from '../pages/ProductDetailPage.vue'
import SearchPage from '../pages/SearchPage.vue'
import ComparePage from '../pages/ComparePage.vue'
import FavoritesPage from '../pages/FavoritesPage.vue'
import CartPage from '../pages/CartPage.vue'
import CheckoutPage from '../pages/CheckoutPage.vue'
import LoginPage from '../pages/LoginPage.vue'
import SignupPage from '../pages/SignupPage.vue'
import ForgotPasswordPage from '../pages/ForgotPasswordPage.vue'
import ResetPasswordPage from '../pages/ResetPasswordPage.vue'
import AccountPage from '../pages/AccountPage.vue'
import AccountProfilePage from '../pages/AccountProfilePage.vue'
import AccountAddressesPage from '../pages/AccountAddressesPage.vue'
import OrdersPage from '../pages/OrdersPage.vue'
import OrderDetailsPage from '../pages/OrderDetailsPage.vue'
import OrderSuccessPage from '../pages/OrderSuccessPage.vue'
import OrderTrackingPage from '../pages/OrderTrackingPage.vue'
import NotFoundPage from '../pages/NotFoundPage.vue'
import FooterInfoPage from '../pages/FooterInfoPage.vue'
import ContactPage from '../pages/ContactPage.vue'
import AdminDashboardPage from '../pages/admin/AdminDashboardPage.vue'
import AdminProductsPage from '../pages/admin/AdminProductsPage.vue'
import AdminCustomersPage from '../pages/admin/AdminCustomersPage.vue'
import AdminCategoriesPage from '../pages/admin/AdminCategoriesPage.vue'
import AdminOrdersPage from '../pages/admin/AdminOrdersPage.vue'
import AdminGenericPage from '../pages/admin/AdminGenericPage.vue'
import AdminPaymentsPage from '../pages/admin/AdminPaymentsPage.vue'
import AdminSettingsPage from '../pages/admin/AdminSettingsPage.vue'
import { useAuthStore } from '../stores/auth'

const router=createRouter({
 history:createWebHistory(import.meta.env.BASE_URL),
 scrollBehavior(to, from, savedPosition) {
  if (savedPosition) return savedPosition
  if (to.path === from.path && to.hash === from.hash) return false
  if (to.hash) return { el: to.hash, behavior: 'smooth' }
  return { top: 0, left: 0 }
 },
 routes:[
  {path:'/',component:MainLayout,children:[
   {path:'',component:HomePage},{path:'products',component:ProductsPage},{path:'products/:slug',component:ProductDetailPage},
   {path:'search',component:SearchPage},{path:'compare',component:ComparePage},{path:'favorites',component:FavoritesPage},
   {path:'about',component:FooterInfoPage,props:{pageKey:'about'}},{path:'contact',component:ContactPage},
   {path:'terms',component:FooterInfoPage,props:{pageKey:'terms'}},{path:'privacy',component:FooterInfoPage,props:{pageKey:'privacy'}},
   {path:'payment-methods',component:FooterInfoPage,props:{pageKey:'paymentMethods'}},
   {path:'cart',component:CartPage},{path:'checkout',component:CheckoutPage,meta:{requiresAuth:true}},{path:'account',component:AccountPage,meta:{requiresAuth:true}},
   {path:'account/profile',component:AccountProfilePage,meta:{requiresAuth:true}},{path:'account/addresses',component:AccountAddressesPage,meta:{requiresAuth:true}},
   {path:'account/orders',component:OrdersPage,meta:{requiresAuth:true}},{path:'account/orders/:id',component:OrderDetailsPage,meta:{requiresAuth:true}},
   {path:'order-submitted/:id',component:OrderSuccessPage,meta:{requiresAuth:true}},{path:'order-tracking',component:OrderTrackingPage,meta:{requiresAuth:true}},
  ]},
  {path:'/',component:AuthLayout,children:[{path:'login',component:LoginPage},{path:'signup',component:SignupPage},{path:'forgot-password',component:ForgotPasswordPage},{path:'reset-password',component:ResetPasswordPage}]},
  {path:'/admin',component:AdminLayout,meta:{requiresAdmin:true},children:[
   {path:'',redirect:'/admin/dashboard'},{path:'dashboard',component:AdminDashboardPage},{path:'products',component:AdminProductsPage},
   {path:'stores',component:AdminGenericPage,props:{title:'Stores'}},{path:'orders',component:AdminOrdersPage},
   {path:'orders/:id',component:AdminOrdersPage},{path:'payments',component:AdminPaymentsPage},
   {path:'customers',component:AdminCustomersPage},{path:'categories',component:AdminCategoriesPage},
   {path:'exchange-rates',component:AdminGenericPage,props:{title:'Exchange rates'}},{path:'settings',component:AdminSettingsPage}
  ]},
  {path:'/:pathMatch(.*)*',component:MainLayout,children:[{path:'',component:NotFoundPage}]}
 ]
})

router.beforeEach(async to => {
 const auth=useAuthStore()
 try {
  await auth.initialize()
 } catch (error) {
  auth.error = error instanceof Error ? error.message : String(error)
  if (to.path === '/login') return true
  return {path:'/login',query:{redirect:to.fullPath}}
 }
 if (to.matched.some(record=>record.meta.requiresAdmin) && !auth.isAdminOrStaff) {
  return {path:'/login',query:{redirect:to.fullPath,admin:'1'}}
 }
 if (to.matched.some(record=>record.meta.requiresAuth) && !auth.user) {
  return {path:'/login',query:{redirect:to.fullPath}}
 }
 return true
})
export default router
