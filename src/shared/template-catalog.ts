/**
 * 内置站点模板库（WordPress 模板，不是界面主题）。
 * 每个模板 = 主题 slug + 插件 + 要建的示例页面 + 预览色块。
 * 安装模板执行器按这份定义去服务器上跑 WP-CLI（见 main/services/templates）。
 */
import type { SiteTemplate } from './domain'

/** 内置模板（id 固定，更新时按 id 覆盖） */
export const BUILTIN_TEMPLATES: SiteTemplate[] = [
  {
    id: 'b2b-foreign-trade',
    name: '外贸 B2B 询盘站',
    category: '外贸 B2B',
    description: '首页、产品分类、关于我们、联系我们，带询盘表单。适合工厂和外贸公司。',
    theme: 'twentytwentyfive',
    plugins: ['contact-form-7', 'wordpress-seo'],
    pages: [
      { title: '首页', slug: 'home' },
      { title: '产品中心', slug: 'products' },
      { title: '关于我们', slug: 'about' },
      { title: '联系我们', slug: 'contact' }
    ],
    palette: ['#0f2b46', '#2f7dd1', '#e9eef5'],
    source: 'builtin',
    enabled: true,
    createdAt: '2026-12-27T00:00:00.000Z',
    updatedAt: '2026-12-27T00:00:00.000Z'
  },
  {
    id: 'woo-store',
    name: 'WooCommerce 独立商城',
    category: '商城',
    description: '商品网格、购物车、结账和一个落地首页。装完自动启用 WooCommerce。',
    theme: 'twentytwentyfour',
    plugins: ['woocommerce', 'wordpress-seo', 'litespeed-cache'],
    pages: [
      { title: '首页', slug: 'home' },
      { title: '商店', slug: 'shop' },
      { title: '关于我们', slug: 'about' }
    ],
    palette: ['#241a3d', '#7b5cff', '#f2eefc'],
    source: 'builtin',
    enabled: true,
    createdAt: '2026-12-27T00:00:00.000Z',
    updatedAt: '2026-12-27T00:00:00.000Z'
  },
  {
    id: 'blog-magazine',
    name: '博客 / 资讯站',
    category: '博客',
    description: '文章列表首页、分类、作者页。适合独立博客和内容站。',
    theme: 'twentytwentythree',
    plugins: ['wordpress-seo'],
    pages: [
      { title: '首页', slug: 'home' },
      { title: '博客', slug: 'blog' },
      { title: '关于', slug: 'about' }
    ],
    palette: ['#1b1f24', '#f0a04b', '#f7f3ea'],
    source: 'builtin',
    enabled: true,
    createdAt: '2026-12-27T00:00:00.000Z',
    updatedAt: '2026-12-27T00:00:00.000Z'
  },
  {
    id: 'portfolio',
    name: '作品集 / 个人主页',
    category: '展示',
    description: '大图展示、项目列表、自我介绍。适合设计师、摄影师、自由职业者。',
    theme: 'twentytwentyfour',
    plugins: [],
    pages: [
      { title: '首页', slug: 'home' },
      { title: '作品', slug: 'works' },
      { title: '关于我', slug: 'about' }
    ],
    palette: ['#141414', '#e6c07b', '#f4f1ea'],
    source: 'builtin',
    enabled: true,
    createdAt: '2026-12-27T00:00:00.000Z',
    updatedAt: '2026-12-27T00:00:00.000Z'
  },
  {
    id: 'restaurant',
    name: '餐饮 / 门店官网',
    category: '本地商家',
    description: '菜单、门店信息、营业时间、地图。适合餐厅、咖啡店。',
    theme: 'twentytwentyfive',
    plugins: ['contact-form-7'],
    pages: [
      { title: '首页', slug: 'home' },
      { title: '菜单', slug: 'menu' },
      { title: '门店', slug: 'store' },
      { title: '预订', slug: 'booking' }
    ],
    palette: ['#3a1d16', '#c8553d', '#f9efe6'],
    source: 'builtin',
    enabled: true,
    createdAt: '2026-12-27T00:00:00.000Z',
    updatedAt: '2026-12-27T00:00:00.000Z'
  },
  {
    id: 'corporate',
    name: '企业官网',
    category: '企业',
    description: '公司介绍、服务、新闻、招聘、联系方式。通用型。',
    theme: 'twentytwentyfour',
    plugins: ['wordpress-seo', 'contact-form-7'],
    pages: [
      { title: '首页', slug: 'home' },
      { title: '服务', slug: 'services' },
      { title: '新闻', slug: 'news' },
      { title: '关于我们', slug: 'about' },
      { title: '联系我们', slug: 'contact' }
    ],
    palette: ['#0e2a2b', '#2a9d8f', '#e7f1ef'],
    source: 'builtin',
    enabled: true,
    createdAt: '2026-12-27T00:00:00.000Z',
    updatedAt: '2026-12-27T00:00:00.000Z'
  }
]
