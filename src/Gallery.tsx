import React, { useState, useRef, useLayoutEffect, useEffect } from 'react';
import gsap from 'gsap';
import { supabase } from './supabaseClient';
import './styles/Gallery.css';

// --- Tipos ---
interface ImageItem {
    id: number;
    title: string;
    image_url: string;
    likes_count?: number; // Campo opcional para contagem
    created_at: string;
    width?: number;  // Necessário para Masonry
    height?: number; // Necessário para Masonry
    tags?: string[]; // Etiquetas da IA
}

interface NavLink {
    label: string;
    href?: string;
    onClick?: () => void;
}

interface NavItem {
    label: string;
    bgColor: string;
    textColor: string;
    links: NavLink[];
}

interface CardNavProps {
    logo?: string;
    items?: NavItem[];
    className?: string;
    ease?: string;
    baseColor?: string;
    menuColor?: string;
    buttonBgColor?: string;
    buttonTextColor?: string;
    onNavigateHome: () => void;
    onSearch: (term: string) => void;
}

// --- Hooks Utilitários para Masonry ---
const useMedia = (queries: string[], values: number[], defaultValue: number): number => {
    const match = () => values[queries.findIndex(q => window.matchMedia(q).matches)] || defaultValue;
    const [value, setValue] = useState(match);
    useEffect(() => {
        const handler = () => setValue(match);
        window.addEventListener('resize', handler);
        return () => window.removeEventListener('resize', handler);
    }, []);
    return value;
};

const useMeasure = <T extends HTMLElement>() => {
    const ref = useRef<T | null>(null);
    const [bounds, setBounds] = useState({ width: 0, height: 0 });
    useLayoutEffect(() => {
        if (ref.current) {
            const ro = new ResizeObserver(([entry]) => {
                setBounds({
                    width: entry.contentRect.width,
                    height: entry.contentRect.height
                });
            });
            ro.observe(ref.current);
            return () => ro.disconnect();
        }
    }, []);
    return [ref, bounds] as const;
};

// --- Componente CardNav ---
const CardNav: React.FC<CardNavProps> = ({
    logo = "Galeria",
    items = [],
    className = '',
    ease = 'power3.out',
    baseColor = '#111',
    menuColor = '#fff',
    buttonBgColor = '#fff',
    buttonTextColor = '#000',
    onNavigateHome,
    onSearch
}) => {
    const [isExpanded, setIsExpanded] = useState(false);
    const [searchOpen, setSearchOpen] = useState(false);
    
    const navRef = useRef<HTMLDivElement>(null);
    const cardsRef = useRef<(HTMLDivElement | null)[]>([]);
    const tlRef = useRef<gsap.core.Timeline | null>(null);

    const createTimeline = () => {
        const navEl = navRef.current;
        if (!navEl) return null;

        // Reset inicial
        if (!isExpanded) {
            gsap.set(navEl, { height: 60 });
            gsap.set(cardsRef.current, { y: 50, opacity: 0 });
        }

        const tl = gsap.timeline({ paused: true });

        tl.to(navEl, {
            height: "auto", // Altura expandida
            duration: 0.4,
            ease
        });

        tl.to(cardsRef.current, { 
            y: 0, 
            opacity: 1, 
            duration: 0.4, 
            ease, 
            stagger: 0.08 
        }, '-=0.2');

        return tl;
    };

    useLayoutEffect(() => {
        tlRef.current = createTimeline();
        return () => {
            tlRef.current?.kill();
        };
    }, [ease]);

    const toggleMenu = () => {
        const tl = tlRef.current;
        if (!tl) return;

        if (!isExpanded) {
            setIsExpanded(true);
            tl.play();
        } else {
            tl.eventCallback("onReverseComplete", () => setIsExpanded(false)).reverse();
        }
    };

    return (
        <div className={`card-nav-container ${className}`}>
            <nav ref={navRef} className={`card-nav`} style={{ backgroundColor: baseColor }}>
                <div className="card-nav-top">
                    <div
                        className={`hamburger-menu`}
                        onClick={toggleMenu}
                        style={{ color: menuColor }}
                    >
                        <div className="hamburger-line" />
                        <div className="hamburger-line" />
                    </div>

                    <div className="logo-container">
                        <span onClick={onNavigateHome} className="logo">{logo}</span>
                    </div>

                    <div className={`search-wrapper ${searchOpen ? 'expanded' : ''}`} style={{ backgroundColor: buttonBgColor }}>
                        <input 
                            type="text" 
                            className="search-input" 
                            placeholder="Pesquisar..." 
                            onChange={(e) => onSearch(e.target.value)}
                        />
                        <button 
                            className="search-btn" 
                            onClick={() => setSearchOpen(!searchOpen)}
                            style={{ color: buttonTextColor }}
                        >
                            <i className={`fa-solid ${searchOpen ? 'fa-xmark' : 'fa-magnifying-glass'}`}></i>
                        </button>
                    </div>
                </div>

                <div className="card-nav-content">
                    {items.map((item, idx) => (
                        <div
                            key={idx}
                            className="nav-card"
                            ref={(el) => { cardsRef.current[idx] = el; }}
                            style={{ backgroundColor: item.bgColor, color: item.textColor }}
                        >
                            <div className="nav-card-label">{item.label}</div>
                            <div className="nav-card-links">
                                {item.links?.map((lnk, i) => (
                                            <button 
                                                key={i} 
                                                className="nav-card-link" 
                                                onClick={() => {
                                                    if (lnk.onClick) {
                                                        lnk.onClick();
                                                        toggleMenu();
                                                    }
                                                }}
                                            >
                                        {lnk.label}
                                            </button>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
            </nav>
        </div>
    );
};

// --- App Principal ---
interface GalleryProps {
    onNavigateHome: () => void;
}

const Gallery: React.FC<GalleryProps> = ({ onNavigateHome }) => {
    const [images, setImages] = useState<ImageItem[]>([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [loading, setLoading] = useState(true);
    const [selectedImage, setSelectedImage] = useState<ImageItem | null>(null);
    const [direction, setDirection] = useState('next');
    const [sortBy, setSortBy] = useState<'recent' | 'popular'>('recent');
    
    // Masonry States
    const columns = useMedia(
        ['(min-width: 1500px)', '(min-width: 1000px)', '(min-width: 600px)'],
        [5, 4, 3],
        2
    );
    const [containerRef, { width: containerWidth }] = useMeasure<HTMLDivElement>();

    useEffect(() => {
        fetchImages();
    }, []);

    const fetchImages = async () => {
        setLoading(true);
        // Busca imagens e junta com a contagem de likes
        const { data: imagesData } = await supabase.from('gallery').select('*').order('created_at', { ascending: false });
        const { data: likesData } = await supabase.from('likes').select('image_id');

        if (imagesData) {
            // Pre-carregar imagens para obter dimensões (Necessário para Masonry)
            const imagesWithMeta = await Promise.all(imagesData.map(async (img) => {
                const count = likesData?.filter(l => l.image_id === img.id).length || 0;
                
                return new Promise<ImageItem>((resolve) => {
                    const image = new Image();
                    image.src = img.image_url;
                    image.onload = () => {
                        resolve({
                            ...img,
                            likes_count: count,
                            width: image.naturalWidth,
                            height: image.naturalHeight
                        });
                    };
                    image.onerror = () => {
                        // Fallback se falhar
                        resolve({ ...img, likes_count: count, width: 400, height: 300 });
                    }
                });
            }));
            
            setImages(imagesWithMeta);
        }
        setLoading(false);
    };

    const handleLike = async (e: React.MouseEvent, imageId: number) => {
        e.stopPropagation(); // Evita abrir o modal ao clicar no coração

        // 1. Obter Email
        const input = prompt("Para dar like, por favor insira o seu email:");
        if (!input) return;
        // Validação simples de email
        if (!input.includes('@')) return alert("Email inválido.");
        const email = input;

        try {
            // 2. Verificar se já deu like em ALGUMA imagem
            const { data: existingLikes } = await supabase
                .from('likes')
                .select('*')
                .eq('user_email', email);

            const currentLike = existingLikes?.find(l => l.image_id === imageId);
            const otherLike = existingLikes?.find(l => l.image_id !== imageId);

            if (currentLike) {
                alert("Você já deu like nesta imagem!");
                return;
            }

            if (otherLike) {
                const confirmSwitch = confirm("Você já deu like em outra foto. Deseja remover o like anterior e dar like nesta?");
                if (!confirmSwitch) return;

                // Remover like anterior
                await supabase.from('likes').delete().eq('id', otherLike.id);

                // Atualizar estado local (remover like da outra imagem)
                setImages(prev => prev.map(img => 
                    img.id === otherLike.image_id 
                        ? { ...img, likes_count: Math.max(0, (img.likes_count || 0) - 1) }
                        : img
                ));
            }

            // 3. Adicionar novo like
            const { error } = await supabase.from('likes').insert([
                { image_id: imageId, user_email: email }
            ]);

            if (error) throw error;
            
            // Atualizar estado local (adicionar like na imagem atual)
            setImages(prev => prev.map(img => 
                img.id === imageId 
                    ? { ...img, likes_count: (img.likes_count || 0) + 1 }
                    : img
            ));
        } catch (error: any) {
            alert("Erro ao dar like: " + error.message);
        }
    };

    const navItems: NavItem[] = [
        {
            label: "Ordenar",
            bgColor: "#222",
            textColor: "#fff",
            links: [
                { label: "Mais Recentes", onClick: () => setSortBy('recent') },
                { label: "Mais Populares", onClick: () => setSortBy('popular') }
            ]
        }
    ];

    // Filtragem e Ordenação
    const filteredImages = images
        .filter(img => {
            const term = searchTerm.toLowerCase();
            const titleMatch = img.title.toLowerCase().includes(term);
            const tagsMatch = img.tags && img.tags.some(tag => tag.toLowerCase().includes(term));
            return titleMatch || tagsMatch;
        })
        .sort((a, b) => {
            if (sortBy === 'popular') return (b.likes_count || 0) - (a.likes_count || 0);
            return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        });

    // Cálculo do Layout Masonry
    const gridItems = React.useMemo(() => {
        if (!containerWidth) return [];
        
        const colHeights = new Array(columns).fill(0);
        const colWidth = containerWidth / columns;
        
        return filteredImages.map(img => {
            // Encontrar a coluna mais curta
            const colIndex = colHeights.indexOf(Math.min(...colHeights));
            
            const x = colIndex * colWidth;
            const y = colHeights[colIndex];
            
            // Calcular altura proporcional baseada na largura da coluna
            const ratio = img.height && img.width ? img.height / img.width : 1;
            const height = colWidth * ratio; // Altura da imagem
            const totalHeight = height + 80; // +80px para padding, texto e botões do card

            colHeights[colIndex] += totalHeight + 20; // +20px gap vertical

            return { ...img, x, y, width: colWidth - 20, height: totalHeight, imageHeight: height };
        });
    }, [filteredImages, columns, containerWidth]);

    // Animação GSAP
    useLayoutEffect(() => {
        if (loading) return;
        
        gridItems.forEach((item, i) => {
            gsap.to(`[data-key="${item.id}"]`, {
                x: item.x,
                y: item.y,
                width: item.width,
                height: item.height,
                opacity: 1,
                duration: 0.5,
                ease: "power3.out",
                delay: i * 0.05 // Stagger effect
            });
        });

    }, [gridItems, loading]);

    // Altura total do container para o scroll funcionar
    const containerHeight = React.useMemo(() => {
        if (gridItems.length === 0) return 0;
        return Math.max(...gridItems.map(i => i.y + i.height));
    }, [gridItems]);

    const handleNext = (e?: React.MouseEvent) => {
        e?.stopPropagation();
        setDirection('next');
        const currentIndex = filteredImages.findIndex(img => img.id === selectedImage?.id);
        if (currentIndex !== -1 && currentIndex < filteredImages.length - 1) {
            setSelectedImage(filteredImages[currentIndex + 1]);
        }
    };

    const handlePrev = (e?: React.MouseEvent) => {
        e?.stopPropagation();
        setDirection('prev');
        const currentIndex = filteredImages.findIndex(img => img.id === selectedImage?.id);
        if (currentIndex > 0) {
            setSelectedImage(filteredImages[currentIndex - 1]);
        }
    };

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (!selectedImage) return;
            if (e.key === 'ArrowRight') handleNext();
            if (e.key === 'ArrowLeft') handlePrev();
            if (e.key === 'Escape') setSelectedImage(null);
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [selectedImage, filteredImages]);

    return (
        <div className="gallery-page">
            <CardNav items={navItems} onNavigateHome={onNavigateHome} onSearch={setSearchTerm} />
            <div className="main-content">
                <div className="masonry-grid" ref={containerRef} style={{ height: containerHeight, position: 'relative' }}>
                    {/* Skeleton Loading */}
                    {loading && Array.from({ length: 6 }).map((_, i) => (
                        <div key={i} className="card-item skeleton-card" style={{ 
                            position: 'relative', 
                            width: '30%', 
                            height: '300px', 
                            margin: '10px',
                            display: 'inline-block' 
                        }}>
                            <div className="skeleton" style={{ width: '100%', height: '180px' }}></div>
                        </div>
                    ))}

                    {!loading && gridItems.map(img => (
                        <div 
                            key={img.id} 
                            data-key={img.id}
                            className="card-item masonry-item" 
                            style={{ padding: '10px', gap: '10px', position: 'absolute', opacity: 0 }}
                        >
                            <div className="card-image-container" onClick={() => setSelectedImage(img)} style={{ height: img.imageHeight }}>
                                <img src={img.image_url} alt={img.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', padding: '0 5px' }}>
                                <span>{img.title}</span>
                                <button onClick={(e) => handleLike(e, img.id)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', color: '#777', fontSize: '0.9rem' }}>
                                    <i className="fa-solid fa-heart" style={{ marginRight: '5px', color: img.likes_count ? '#ff4444' : '#555' }}></i>
                                    {img.likes_count || 0}
                                </button>
                            </div>
                        </div>
                    ))}
                    {!loading && filteredImages.length === 0 && (
                        <div style={{ gridColumn: '1 / -1', textAlign: 'center', color: '#777', padding: '40px' }}>Nenhuma imagem encontrada.</div>
                    )}
                </div>
            </div>

            {/* Modal de Imagem Expandida */}
            {selectedImage && (
                <div className="modal-overlay" onClick={() => setSelectedImage(null)}>
                    <button className="modal-close-btn" onClick={() => setSelectedImage(null)}>
                        <i className="fa-solid fa-xmark"></i>
                    </button>

                    {filteredImages.findIndex(img => img.id === selectedImage.id) > 0 && (
                        <button className="modal-nav-btn prev" onClick={handlePrev}>
                            <i className="fa-solid fa-chevron-left"></i>
                        </button>
                    )}

                    {filteredImages.findIndex(img => img.id === selectedImage.id) < filteredImages.length - 1 && (
                        <button className="modal-nav-btn next" onClick={handleNext}>
                            <i className="fa-solid fa-chevron-right"></i>
                        </button>
                    )}

                    <div className="modal-card" onClick={(e) => e.stopPropagation()}>
                        <img key={selectedImage.id} src={selectedImage.image_url} alt={selectedImage.title} className={`modal-image ${direction}`} />

                        <div className="modal-footer">
                            <h3>{selectedImage.title}</h3>
                            <a 
                                href={selectedImage.image_url} 
                                target="_blank" 
                                rel="noopener noreferrer" 
                                className="download-btn"
                            >
                                <i className="fa-solid fa-download"></i> Baixar
                            </a>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Gallery;