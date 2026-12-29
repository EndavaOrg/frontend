import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { auth } from '../util/firebaseAuth';
import { createUserWithEmailAndPassword, deleteUser, type User } from 'firebase/auth';
import { validatePhone } from '../utils/validation';

const RegisterForm: React.FC = () => {
  const [isLoading, setIsLoading] = useState(false);
  const [form, setForm] = useState({
    ime: '',
    priimek: '',
    telefon: '',
    email: '',
    geslo: '',
  });
  const navigate = useNavigate();
  // createUserWithEmailAndPassword uporabnika takoj prijavi. Med registracijo zato ne preusmerjamo na "/",
  // sicer se registracija v bazi (backend) ne konča pred preusmeritvijo in napaka se ne prikaže.
  const submitting = useRef(false);

  const [errors, setErrors] = useState({
    telefon: '',
  });

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged((user) => {
      if (user && !submitting.current) {
        navigate("/");
      }
    });

    return () => unsubscribe();
  }, [navigate]);

  const [message, setMessage] = useState('');
  const API_BASE_URL = import.meta.env.VITE_BACKEND_API_URL;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));

    if (name === 'telefon') {
      setErrors((prev) => ({ ...prev, telefon: validatePhone(value) }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const phoneError = validatePhone(form.telefon);
    if (phoneError) {
      setErrors((prev) => ({ ...prev, telefon: phoneError }));
      return;
    }

    setIsLoading(true);
    submitting.current = true;
    let createdUser: User | null = null;

    try {
      const userCredential = await createUserWithEmailAndPassword(auth, form.email, form.geslo);
      const user = userCredential.user;
      createdUser = user;
      const token = await user.getIdToken();

      // 2. Send form data to backend
      const res = await fetch(`${API_BASE_URL}/api/users/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ime: form.ime,
          priimek: form.priimek,
          telefon: form.telefon,
          email: form.email,
          token: token
        }),
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.message || 'Napaka pri registraciji');
      }

      await res.json();
      setMessage('✅ Registracija uspešna!');
      navigate('/preferences');
    } catch (error: any) {
      // Račun v Firebase je nastal, v bazi pa ne: brez brisanja bi bil e-poštni naslov »zaseden«,
      // prijava pa bi vračala »User not found«. Firebase račun zato izbrišemo, da lahko uporabnik poskusi znova.
      if (createdUser) await deleteUser(createdUser).catch(() => undefined);
      setMessage(`❌ Napaka: ${error.message}`);
    } finally {
      submitting.current = false;
      setIsLoading(false);
    }
  };

  return (
    <div className="container mt-5">
      <div className="row justify-content-center">
        <div className="col-md-8 col-lg-6">
          <div className="card shadow-lg p-4">
            <h2 className="text-center mb-4">Registracija</h2>

            {message && <div className="alert alert-info text-center">{message}</div>}

            <form onSubmit={handleSubmit}>
              {[
                { name: 'ime', label: 'Ime' },
                { name: 'priimek', label: 'Priimek' },
                { name: 'telefon', label: 'Telefonska številka' },
                { name: 'email', label: 'Email naslov', type: 'email' },
                { name: 'geslo', label: 'Geslo', type: 'password' },
              ].map(({ name, label, type = 'text' }) => (
                <div className="mb-3" key={name}>
                  <label htmlFor={name} className="form-label">{label}</label>
                  <input
                    type={type}
                    className={`form-control ${name === 'telefon' && errors.telefon ? 'is-invalid' : ''
                      }`}
                    id={name}
                    name={name}
                    placeholder={`Vnesi ${label.toLowerCase()}`}
                    value={(form as any)[name]}
                    onChange={handleChange}
                    required
                  />
                  {name === 'telefon' && errors.telefon && (
                    <div className="invalid-feedback">{errors.telefon}</div>
                  )}
                </div>
              ))}

              <button type="submit" className="btn btn-primary w-100 mt-3" disabled={isLoading}>
              {isLoading ? (
                <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
              ) : null}
              Registriraj se!
            </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};

export default RegisterForm;