import { Link } from 'react-router-dom';
import { ROUTES } from '../constants/routes';
import { serviceCategories } from '../constants/serviceCategories';
import { imageAssets } from '../data/imageAssets';
import { useCatalogServices } from '../hooks/useCatalogServices';
import SearchBar from '../components/ui/SearchBar';
import ServiceCard from '../components/ui/ServiceCard';
import Button from '../components/ui/Button';

export default function HomePage() {
  const { services, liveServices } = useCatalogServices();
  const featuredLive = liveServices.filter((service) => service.featured);
  const nonFeaturedLive = liveServices.filter((service) => !service.featured);
  const starterFeatured = services.filter((service) => !service.isLive && service.featured);
  const featuredServices = [...featuredLive, ...nonFeaturedLive, ...starterFeatured].slice(0, 6);

  return (
    <main>
      <section className="home-hero">
        <div className="container home-hero-grid">
          <div className="home-hero-content">
            <p className="eyebrow">سوق جامعي إنساني</p>
            <h1>مهارة من طالب،<br /><span>حلّ لطالب.</span></h1>
            <p className="home-hero-lead">اكتشف خدمات عملية يقدمها طلاب لطلاب، أو انشر مهارتك وابدأ ببيع خدماتك واستقبال طلبات زملائك مباشرة.</p>
            <div className="row home-hero-actions">
              <Button to={ROUTES.services}>تصفح كل الخدمات</Button>
              <Button to={ROUTES.sell} variant="secondary">اعرض خدمتك للبيع</Button>
            </div>
            <p className="home-sample-note">الحسابات والخدمات المنشورة والطلبات والتقييمات تعمل فعليًا عبر Firebase وCloud Firestore.</p>
          </div>
          <div className="home-hero-visual">
            <img src={imageAssets.hero} alt="مساحة عمل جامعية تمثل التعاون وتبادل المهارات" />
            <div className="hero-caption"><span>مساحة واحدة</span><strong>للمهارات التي تعرفها الجامعة</strong></div>
          </div>
        </div>
      </section>

      <section className="container page-section home-search-section" aria-labelledby="search-heading">
        <div className="section-heading">
          <div><p className="eyebrow">ابدأ من احتياجك</p><h2 id="search-heading">ما الخدمة التي تبحث عنها؟</h2></div>
          <Link className="text-link" to={ROUTES.search}>عرض نتائج البحث</Link>
        </div>
        <SearchBar />
      </section>

      <section className="container page-section" aria-labelledby="categories-heading">
        <div className="section-heading"><div><p className="eyebrow">مسارات واضحة</p><h2 id="categories-heading">تصفح حسب التصنيف</h2></div><Link className="text-link" to={ROUTES.categories}>كل التصنيفات</Link></div>
        <div className="category-grid">
          {serviceCategories.map((category) => (
            <Link className="category-card card" key={category.id} to={`${ROUTES.search}?category=${encodeURIComponent(category.id)}`}>
              <img src={imageAssets[category.imageKey] || imageAssets.hero} alt="" />
              <span className="category-card-body"><strong>{category.name}</strong><span>{category.description}</span><span className="category-card-link">استكشف التصنيف</span></span>
            </Link>
          ))}
        </div>
      </section>

      <section className="container page-section" aria-labelledby="featured-heading">
        <div className="section-heading"><div><p className="eyebrow">اختيارات السوق</p><h2 id="featured-heading">أبرز الخدمات المتاحة</h2></div><Link className="text-link" to={ROUTES.services}>كل الخدمات</Link></div>
        {featuredServices.length ? <div className="service-grid featured-service-grid">{featuredServices.map((service) => <ServiceCard key={service.id} service={service} />)}</div> : <p className="notice">لا توجد خدمات مضافة بعد.</p>}
      </section>
    </main>
  );
}
