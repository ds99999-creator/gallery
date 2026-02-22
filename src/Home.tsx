import React, { Children, cloneElement, forwardRef, useEffect, useMemo, useRef } from 'react';
import gsap from 'gsap';
import './styles/Home.css';

// --- Tipos ---
interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
    title: string;
    icon: string;
    children: React.ReactNode;
}

interface CardSwapProps {
    width?: number;
    height?: number;
    cardDistance?: number;
    verticalDistance?: number;
    delay?: number;
    children: React.ReactNode;
}

// --- Componente Card ---
const Card = forwardRef<HTMLDivElement, CardProps>(({ title, icon, children, ...rest }, ref) => (
    <div ref={ref} {...rest} className="card">
        <div className="card-header">
            <i className={icon}></i>
            <span>{title}</span>
        </div>
        <div className="card-content">
            {children}
        </div>
    </div>
));

// --- Lógica de Posicionamento ---
const makeSlot = (i: number, distX: number, distY: number, total: number) => ({
    x: i * distX,
    y: -i * distY,
    z: -i * 80,
    zIndex: total - i
});

// --- Componente CardSwap ---
const CardSwap: React.FC<CardSwapProps> = ({
    width = 800,
    height = 550,
    cardDistance = 55,
    verticalDistance = 50,
    delay = 4500,
    children
}) => {
    const childArr = useMemo(() => Children.toArray(children), [children]);
    // Cria refs para cada filho
    const refs = useMemo(() => childArr.map(() => React.createRef<HTMLDivElement>()), [childArr.length]);
    const order = useRef<number[]>(Array.from({ length: childArr.length }, (_, i) => i));

    useEffect(() => {
        const total = refs.length;

        // Configuração Inicial
        refs.forEach((r, i) => {
            if (r.current) {
                const slot = makeSlot(i, cardDistance, verticalDistance, total);
                gsap.set(r.current, {
                    x: slot.x,
                    y: slot.y,
                    z: slot.z,
                    xPercent: -50,
                    yPercent: -50,
                    zIndex: slot.zIndex,
                    force3D: true
                });
            }
        });

        const swap = () => {
            const [front, ...rest] = order.current;
            if (front === undefined || !refs[front]) return;
            const elFront = refs[front].current;
            
            if (!elFront) return;

            const tl = gsap.timeline();

            // Animação de saída
            tl.to(elFront, {
                x: 0,
                y: 600,
                rotation: 5,
                scale: 1.1,
                duration: 0.5,
                ease: "power2.in"
            });

            // Cartas de trás deslizam para frente
            rest.forEach((idx, i) => {
                const el = refs[idx].current;
                if (el) {
                    const slot = makeSlot(i, cardDistance, verticalDistance, total);
                    tl.to(el, {
                        x: slot.x,
                        y: slot.y,
                        z: slot.z,
                        zIndex: slot.zIndex,
                        rotation: 0,
                        scale: 1,
                        duration: 0.6,
                        ease: "power2.inOut"
                    }, "<0.05");
                }
            });

            // Reentrada da carta
            const backSlot = makeSlot(total - 1, cardDistance, verticalDistance, total);
            tl.set(elFront, { zIndex: backSlot.zIndex });
            tl.to(elFront, {
                x: backSlot.x,
                y: backSlot.y,
                z: backSlot.z,
                rotation: 0,
                scale: 1,
                duration: 0.7,
                ease: "power2.out"
            });

            order.current = [...rest, front];
        };

        const interval = setInterval(swap, delay);
        return () => clearInterval(interval);
    }, [cardDistance, verticalDistance, delay, refs]);

    return (
        <div className="card-swap-container" style={{ width, height }}>
            {childArr.map((child, i) => {
                if (React.isValidElement(child)) {
                    return cloneElement(child as React.ReactElement<any>, {
                        ref: refs[i],
                        style: { width, height }
                    });
                }
                return child;
            })}
        </div>
    );
};

// --- Página Principal ---
interface HomeProps {
    onNavigate: () => void;
}

const Home: React.FC<HomeProps> = ({ onNavigate }) => {
    return (
        <div className="home-container">
            <div className="text-section">
                <h1>Galeria de Imagens Exclusiva</h1>
                <p>Explore nossa coleção selecionada de momentos únicos e visuais deslumbrantes.</p>
                <button onClick={onNavigate} className="gallery-btn">Ir para a galeria de imagens</button>
            </div>

            <CardSwap
                width={800}
                height={550}
                cardDistance={55}
                verticalDistance={50}
                delay={4500}
            >
                <Card title="Natureza" icon="fa-solid fa-leaf">
                    <div className="number-overlay">1</div>
                </Card>
                <Card title="Urbano" icon="fa-solid fa-city">
                    <div className="number-overlay">2</div>
                </Card>
                <Card title="Retratos" icon="fa-solid fa-user">
                    <div className="number-overlay">3</div>
                </Card>
            </CardSwap>
        </div>
    );
};

export default Home;