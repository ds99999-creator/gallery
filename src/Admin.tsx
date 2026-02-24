import React, { useState, useEffect, useRef } from 'react';
import { createClient } from '@supabase/supabase-js';
import { supabase } from './supabaseClient';
import './styles/Admin.css';
import * as faceapi from '@vladmandic/face-api';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://tlzqxmzexdjpflhwcidu.supabase.co';
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_wvbA31DznagMRAuO5KFquA_C9Ih0tIi';

interface AdminProps {
    onNavigateHome: () => void;
}

// Tipo para as imagens listadas
interface ImageItem {
    id: number;
    title: string;
    image_url: string;
    user_id: string;
    created_at: string;
}

// Tipo para os perfis de utilizador
interface UserProfile {
    id: string;
    role: 'admin' | 'subadmin' | 'user';
}

interface LogItem {
    id: string;
    created_at: string;
    user: string;
    action: 'Upload' | 'Like' | 'Delete';
    target: string;
}

const Admin: React.FC<AdminProps> = () => {
    const [title, setTitle] = useState('');
    const [image, setImage] = useState<File | null>(null);
    const [loading, setLoading] = useState(false);
    const [myImages, setMyImages] = useState<ImageItem[]>([]);
    const [userRole, setUserRole] = useState<string>('');
    const [userId, setUserId] = useState<string>('');
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [menuOpen, setMenuOpen] = useState(false);
    const menuRef = useRef<HTMLDivElement>(null);
    
    // Novos estados para Gestão de Equipa
    const [activeTab, setActiveTab] = useState<'gallery' | 'team' | 'logs'>('gallery');
    const [teamMembers, setTeamMembers] = useState<UserProfile[]>([]);
    const [logs, setLogs] = useState<LogItem[]>([]);
    const [newEmail, setNewEmail] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [modelsLoaded, setModelsLoaded] = useState(false);

    // Carregar imagens e role ao iniciar
    useEffect(() => {
        fetchImages();
        checkUserRole();
        fetchTeam();
        fetchLogs();
        loadAIModels();
    }, []);

    const loadAIModels = async () => {
        try {
            // Carrega os modelos de uma CDN pública (pode ser lento na primeira vez)
            const MODEL_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model/';
            await Promise.all([
                faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
                faceapi.nets.ageGenderNet.loadFromUri(MODEL_URL)
            ]);
            setModelsLoaded(true);
            console.log("IA: Modelos carregados com sucesso");
        } catch (err) {
            console.error("IA: Erro ao carregar modelos", err);
        }
    };

    // Fechar menu ao clicar fora
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
                setMenuOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const checkUserRole = async () => {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
            setUserId(user.id);
            const { data } = await supabase.from('profiles').select('role').eq('id', user.id).single();
            if (data) setUserRole(data.role);
        }
    };

    const fetchImages = async () => {
        // Busca as últimas 20 imagens para gerir
        const { data } = await supabase.from('gallery').select('*').order('created_at', { ascending: false }).limit(20);
        if (data) setMyImages(data);
    };

    const fetchTeam = async () => {
        // Busca todos os perfis
        const { data } = await supabase.from('profiles').select('*').order('role');
        if (data) setTeamMembers(data as UserProfile[]);
    };

    const fetchLogs = async () => {
        // Busca uploads
        const { data: uploads } = await supabase.from('gallery').select('*').order('created_at', { ascending: false }).limit(50);
        
        // Busca likes (com join para pegar o título da imagem)
        const { data: likes } = await supabase.from('likes').select('*, gallery(title)').order('created_at', { ascending: false }).limit(50);

        // Busca logs de atividade (ex: deletes)
        const { data: activities } = await supabase.from('activity_logs').select('*').order('created_at', { ascending: false }).limit(50);

        const uploadLogs: LogItem[] = (uploads || []).map(u => ({
            id: `up-${u.id}`,
            created_at: u.created_at,
            user: u.user_id || 'Sistema',
            action: 'Upload',
            target: u.title
        }));

        const likeLogs: LogItem[] = (likes || []).map(l => ({
            id: `lk-${l.id}`,
            created_at: l.created_at,
            user: l.user_email || 'Anónimo',
            action: 'Like',
            target: (l.gallery as any)?.title || 'Imagem'
        }));

        const activityLogs: LogItem[] = (activities || []).map(a => ({
            id: `act-${a.id}`,
            created_at: a.created_at,
            user: a.user_id || 'Sistema',
            action: a.action as 'Delete',
            target: a.details
        }));

        const combined = [...uploadLogs, ...likeLogs, ...activityLogs].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0, 50);
        setLogs(combined);
    };

    const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            // Validação de tipo (PNG, JPEG ou WebP)
            if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
                alert('Apenas imagens PNG, JPEG e WebP são permitidas.');
                return;
            }

            // Validação de tamanho (máx 500KB)
            if (file.size > 500 * 1024) {
                alert('A imagem deve ter no máximo 500KB.');
                return;
            }

            setImage(file);
            setPreviewUrl(URL.createObjectURL(file));
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        // Validação de permissão antes de tentar enviar
        if (userRole !== 'admin' && userRole !== 'subadmin') {
            alert(`Erro de Permissão:\nO seu utilizador tem o cargo "${userRole || 'desconhecido'}".\n\nVá ao Supabase > Table Editor > tabela 'profiles' e mude o seu role para "admin".`);
            return;
        }

        if (!image || !title) {
            alert('Por favor, preencha o título e escolha uma imagem.');
            return;
        }

        setLoading(true);

        try {
            // 0. Análise de IA (Deteção de Pessoas e Género)
            let detectedTags: string[] = [];
            if (modelsLoaded && image) {
                try {
                    // Criar elemento de imagem temporário para a IA ler
                    const img = document.createElement('img');
                    img.src = URL.createObjectURL(image);
                    await new Promise<void>((resolve) => { img.onload = () => resolve(); });

                    // Detetar rostos e género
                    const detections = await faceapi.detectAllFaces(img, new faceapi.TinyFaceDetectorOptions()).withAgeAndGender();
                    
                    if (detections.length > 0) {
                        detectedTags.push('pessoa'); // Se detetou rosto, é pessoa
                        
                        detections.forEach(d => {
                            // Se a certeza for maior que 60%
                            if (d.genderProbability > 0.6) {
                                const genderTag = d.gender === 'male' ? 'homem' : 'mulher';
                                detectedTags.push(genderTag);
                                console.log(`IA Detetou: ${genderTag} (${(d.genderProbability * 100).toFixed(0)}% certeza)`);
                            }
                        });
                    }
                    // Remover duplicados (ex: 2 homens na foto)
                    detectedTags = [...new Set(detectedTags)];
                } catch (aiErr) {
                    console.error("Erro na análise de IA:", aiErr);
                }
            }

            // 1. Upload da Imagem para o Storage
            const fileExt = image.name.split('.').pop();
            const fileName = `${Date.now()}.${fileExt}`;
            const { error: uploadError } = await supabase.storage
                .from('images')
                .upload(fileName, image);

            if (uploadError) throw uploadError;

            // 2. Pegar a URL pública da imagem
            const { data: { publicUrl } } = supabase.storage
                .from('images')
                .getPublicUrl(fileName);

            // 3. Salvar os dados na Tabela (Database)
            const { error: dbError } = await supabase
                .from('gallery')
                .insert([
                    { title, image_url: publicUrl, tags: detectedTags }
                ]);

            if (dbError) throw dbError;

            alert('Imagem adicionada com sucesso!');
            setTitle('');
            setImage(null);
            setPreviewUrl(null);
            fetchImages(); // Atualiza a lista
            fetchLogs();   // Atualiza os logs
        } catch (error: any) {
            console.error('Erro:', error);
            alert('Erro ao fazer upload: ' + error.message);
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = async (id: number, title: string, imageUrl: string) => {
        if (!confirm('Tem a certeza que quer apagar esta imagem?')) return;

        // 1. Tentar apagar da tabela (As Policies do Supabase vão impedir se não for permitido)
        const { error } = await supabase.from('gallery').delete().eq('id', id);

        if (error) {
            alert('Erro: Você não tem permissão para apagar esta imagem.');
        } else {
            // 2. Apagar do Storage
            try {
                // Extrai o nome do ficheiro, remove query params (ex: ?t=123) e descodifica (ex: %20 -> espaço)
                const rawFileName = imageUrl.split('/').pop()?.split('?')[0];
                
                if (rawFileName) {
                    const fileName = decodeURIComponent(rawFileName);
                    const { error: storageError } = await supabase.storage
                        .from('images')
                        .remove([fileName]);

                    if (storageError) {
                        console.error('Erro ao apagar do storage:', storageError);
                        alert('Aviso: Imagem removida da lista, mas erro ao apagar ficheiro físico: ' + storageError.message);
                    }
                }
            } catch (err) {
                console.error('Erro ao processar remoção do ficheiro:', err);
            }
            // Registar no Log
            await supabase.from('activity_logs').insert([{
                user_id: userId,
                action: 'Delete',
                details: title
            }]);

            alert('Imagem apagada!');
            fetchImages();
            fetchLogs();
        }
    };

    const handleCreateSubadmin = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newEmail || !newPassword) return alert('Preencha email e senha.');

        setLoading(true);
        try {
            // Truque: Criar um cliente temporário para não fazer logout do Admin atual
            const tempClient = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false } });
            
            const { data, error } = await tempClient.auth.signUp({
                email: newEmail,
                password: newPassword
            });

            if (error) throw error;

            if (data.user) {
                // Atualizar o cargo para subadmin
                const { error: updateError } = await supabase.from('profiles').update({ role: 'subadmin' }).eq('id', data.user.id);
                if (updateError) throw new Error('Conta criada, mas falha ao definir como Subadmin: ' + updateError.message);

                alert('Subadmin criado com sucesso!');
                setNewEmail('');
                setNewPassword('');
                fetchTeam();
            }
        } catch (error: any) {
            if (error.message && error.message.includes('rate limit')) {
                alert('⚠️ Limite de segurança do Supabase atingido.\n\nSolução:\n1. Vá ao Supabase > Authentication > Providers > Email.\n2. Desative a opção "Confirm email".\n3. Tente novamente.');
            } else {
                alert('Erro ao criar conta: ' + error.message);
            }
        } finally {
            setLoading(false);
        }
    };

    const handleChangeRole = async (id: string, newRole: string) => {
        const { error } = await supabase.from('profiles').update({ role: newRole }).eq('id', id);
        if (error) alert('Erro ao atualizar cargo: ' + error.message);
        else fetchTeam();
    };

    const handleDeleteUser = async (id: string) => {
        if (!confirm('Tem a certeza que quer remover este membro da equipa?')) return;

        const { error } = await supabase.from('profiles').delete().eq('id', id);
        if (error) alert('Erro ao remover membro: ' + error.message);
        else fetchTeam();
    };

    const handleClearLogs = async () => {
        if (userRole !== 'admin') return alert('Apenas administradores podem limpar os logs.');
        
        if (!confirm('Isto irá apagar permanentemente o histórico de atividades (ex: registos de imagens apagadas).\n\nNota: Os registos de "Upload" e "Like" não serão apagados pois representam dados ativos na galeria.')) return;

        const { error } = await supabase.from('activity_logs').delete().gt('id', 0);
        
        if (error) {
            alert('Erro ao limpar logs: ' + error.message);
        } else {
            fetchLogs();
        }
    };

    const canDelete = (imgUserId: string) => userRole === 'admin' || (userRole === 'subadmin' && imgUserId === userId);

    return (
        <div className="admin-container">
            <div className="admin-header">
                <div>
                    <h1>Dashboard</h1>
                    <p style={{ color: '#777', marginTop: '5px' }}>Gerencie a sua galeria de imagens</p>
                </div>

                {/* Navegação de Abas (Apenas para Admin) */}
                {userRole === 'admin' && (
                    <div className="admin-tabs">
                        <button className={`tab-btn ${activeTab === 'gallery' ? 'active' : ''}`} onClick={() => setActiveTab('gallery')}>
                            <i className="fa-solid fa-images"></i> Galeria
                        </button>
                        <button className={`tab-btn ${activeTab === 'team' ? 'active' : ''}`} onClick={() => setActiveTab('team')}>
                            <i className="fa-solid fa-users-gear"></i> Equipa
                        </button>
                        <button className={`tab-btn ${activeTab === 'logs' ? 'active' : ''}`} onClick={() => setActiveTab('logs')}>
                            <i className="fa-solid fa-list-ul"></i> Logs
                        </button>
                    </div>
                )}

                <div className="admin-actions" ref={menuRef}>
                    <button 
                        className={`hamburger-btn ${menuOpen ? 'active' : ''}`} 
                        onClick={() => setMenuOpen(!menuOpen)}
                    >
                        <span className="bar"></span>
                        <span className="bar"></span>
                        <span className="bar"></span>
                    </button>

                    {menuOpen && (
                        <div className="admin-menu-dropdown">
                            <div className="role-badge">
                                <i className="fa-solid fa-shield-halved" style={{ marginRight: '8px' }}></i>
                                {userRole || 'Sem cargo'}
                            </div>
                            <button onClick={() => supabase.auth.signOut()} className="header-btn btn-logout">
                                <i className="fa-solid fa-right-from-bracket"></i> Sair
                            </button>
                        </div>
                    )}
                </div>
            </div>

            <div style={{ maxWidth: '1200px', margin: '-30px auto 20px', color: '#555', fontSize: '0.8rem', textAlign: 'right' }}>
                ID: {userId}
            </div>
            
            <div className="admin-content">
                {activeTab === 'gallery' && (
                    <>
                {/* Coluna da Esquerda: Upload */}
                <div className="upload-section">
                    <h3 style={{ marginBottom: '20px' }}><i className="fa-solid fa-cloud-arrow-up"></i> Upload</h3>
                    <form onSubmit={handleSubmit}>
                        {!modelsLoaded && (
                            <div style={{ padding: '10px', background: '#fff3cd', color: '#856404', borderRadius: '4px', marginBottom: '15px', fontSize: '0.9rem' }}>
                                <i className="fa-solid fa-spinner fa-spin"></i> A carregar inteligência artificial...
                            </div>
                        )}
                        <div className="form-group">
                            <label>Título da Imagem</label>
                            <input 
                                type="text" 
                                value={title} 
                                onChange={(e) => setTitle(e.target.value)} 
                                placeholder="Ex: Montanhas Nevadas" 
                            />
                        </div>

                        <div className="form-group">
                            <label>Ficheiro</label>
                            <div className="drop-zone" onClick={() => document.getElementById('fileInput')?.click()}>
                                {previewUrl ? (
                                    <img src={previewUrl} alt="Preview" className="image-preview" />
                                ) : (
                                    <div style={{ color: '#666' }}>
                                        <i className="fa-solid fa-image" style={{ fontSize: '2rem', marginBottom: '10px', display: 'block' }}></i>
                                        <p>Clique para selecionar uma imagem</p>
                                    </div>
                                )}
                                <input 
                                    id="fileInput"
                                    type="file" 
                                    accept="image/png, image/jpeg, image/webp" 
                                    onChange={handleImageChange} 
                                    style={{ display: 'none' }} 
                                />
                            </div>
                        </div>

                        <button type="submit" className="submit-btn" disabled={loading}>
                            {loading ? <><i className="fa-solid fa-spinner fa-spin"></i> Enviando...</> : 'Publicar Imagem'}
                        </button>
                    </form>
                </div>

                {/* Coluna da Direita: Gestão */}
                <div className="manage-section">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                        <h3><i className="fa-solid fa-images"></i> Galeria ({myImages.length})</h3>
                        <button onClick={fetchImages} style={{ background: 'transparent', border: 'none', color: '#777', cursor: 'pointer' }}>
                            <i className="fa-solid fa-rotate-right"></i> Atualizar
                        </button>
                    </div>

                    <div className="image-grid">
                        {myImages.map(img => (
                            <div key={img.id} className="image-card">
                                <img src={img.image_url} alt={img.title} />
                                {canDelete(img.user_id) && (
                                    <div className="delete-overlay">
                                        <button 
                                            className="delete-btn"
                                            onClick={() => handleDelete(img.id, img.title, img.image_url)}
                                            title="Apagar imagem"
                                        >
                                            <i className="fa-solid fa-trash"></i>
                                        </button>
                                    </div>
                                )}
                                <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: '10px', background: 'linear-gradient(to top, rgba(0,0,0,0.8), transparent)', fontSize: '0.8rem' }}>
                                    {img.title}
                                </div>
                            </div>
                        ))}
                        
                        {myImages.length === 0 && (
                            <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '40px', color: '#555', border: '2px dashed #333', borderRadius: '16px' }}>
                                Nenhuma imagem encontrada.
                            </div>
                        )}
                    </div>
                </div>
                    </>
                )}

                {activeTab === 'team' && (
                    /* ABA DE EQUIPA */
                    <div className="team-section" style={{ width: '100%', display: 'flex', gap: '40px', flexWrap: 'wrap' }}>
                        {/* Criar Novo Subadmin */}
                        <div className="upload-section">
                            <h3 style={{ marginBottom: '20px' }}><i className="fa-solid fa-user-plus"></i> Criar Subadmin</h3>
                            <form onSubmit={handleCreateSubadmin}>
                                <div className="form-group">
                                    <label>Email</label>
                                    <input type="email" value={newEmail} onChange={e => setNewEmail(e.target.value)} placeholder="email@exemplo.com" />
                                </div>
                                <div className="form-group">
                                    <label>Senha</label>
                                    <input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="******" />
                                </div>
                                <button type="submit" className="submit-btn" disabled={loading}>
                                    {loading ? 'Criando...' : 'Criar Conta'}
                                </button>
                            </form>
                        </div>

                        {/* Lista de Utilizadores */}
                        <div className="manage-section">
                            <h3 style={{ marginBottom: '20px' }}><i className="fa-solid fa-users"></i> Membros da Equipa</h3>
                            <div className="user-list">
                                {teamMembers.map(member => (
                                    <div key={member.id} className="user-card">
                                        <div className="user-info">
                                            <div className="user-avatar"><i className="fa-solid fa-user"></i></div>
                                            <div>
                                                <div style={{ fontSize: '0.8rem', color: '#777' }}>ID: {member.id.slice(0, 8)}...</div>
                                                <div style={{ fontWeight: 'bold', color: member.role === 'admin' ? '#9b4dff' : 'white' }}>{member.role.toUpperCase()}</div>
                                            </div>
                                        </div>
                                        {member.id !== userId && (
                                            <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                                                <select value={member.role} onChange={(e) => handleChangeRole(member.id, e.target.value)} className="role-select">
                                                    <option value="subadmin">Subadmin</option>
                                                    <option value="admin">Admin</option>
                                                </select>
                                                <button onClick={() => handleDeleteUser(member.id)} style={{ background: '#ff4444', color: 'white', border: 'none', width: '30px', height: '30px', borderRadius: '50%', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                                    <i className="fa-solid fa-trash"></i>
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                )}

                {activeTab === 'logs' && (
                    /* ABA DE LOGS */
                    <div className="manage-section" style={{ width: '100%' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                            <h3><i className="fa-solid fa-clock-rotate-left"></i> Histórico de Atividade</h3>
                            {userRole === 'admin' && (
                                <button onClick={handleClearLogs} style={{ background: '#330000', color: '#ffaaaa', border: '1px solid #550000', padding: '8px 16px', borderRadius: '8px', cursor: 'pointer', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <i className="fa-solid fa-trash-can"></i> Limpar Histórico
                                </button>
                            )}
                        </div>
                        <div style={{ overflowX: 'auto' }}>
                            <table className="log-table">
                                <thead>
                                    <tr>
                                        <th>Data / Hora</th>
                                        <th>Utilizador (ID)</th>
                                        <th>Imagem</th>
                                        <th>Ação</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {logs.map(log => (
                                        <tr key={log.id}>
                                            <td>{new Date(log.created_at).toLocaleString()}</td>
                                            <td><span className="log-user-id">{(log.user || '').includes('@') ? log.user : (log.user || '').includes('-') ? (log.user || '').split('-')[0] + '...' : log.user}</span></td>
                                            <td>{log.target}</td>
                                            <td>
                                                <span style={{ color: log.action === 'Upload' ? '#4caf50' : log.action === 'Delete' ? '#ff4444' : '#e91e63', fontWeight: 'bold' }}>
                                                    {log.action === 'Like' && <i className="fa-solid fa-heart" style={{ marginRight: '5px' }}></i>}
                                                    {log.action === 'Delete' && <i className="fa-solid fa-trash" style={{ marginRight: '5px' }}></i>}
                                                    {log.action}
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default Admin;